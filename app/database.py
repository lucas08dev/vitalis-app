"""Conexão com o banco SQLite usando SQL puro (módulo sqlite3)."""
import os
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Annotated

from dotenv import load_dotenv
from fastapi import Depends

SCHEMA_PATH = Path(__file__).with_name("schema.sql")

# Lê o .env da raiz do projeto; variáveis já definidas no terminal têm prioridade
load_dotenv(Path(__file__).resolve().parent.parent / ".env")


def caminho_banco() -> str:
    """Caminho do arquivo do banco (pode ser trocado pela variável AGENDA_DB)."""
    return os.environ.get("AGENDA_DB", "agenda.db")


def conectar() -> sqlite3.Connection:
    # O FastAPI pode abrir, usar e fechar a conexão em threads diferentes dentro da
    # mesma requisição. É seguro: cada requisição tem a sua própria conexão.
    conn = sqlite3.connect(caminho_banco(), check_same_thread=False, timeout=10)
    conn.row_factory = sqlite3.Row          # linhas acessíveis como dicionário
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def _colunas(conn: sqlite3.Connection, tabela: str) -> set[str]:
    return {r["name"] for r in conn.execute(f"PRAGMA table_info({tabela})")}


def _migrar_versao_sem_contas(conn: sqlite3.Connection) -> None:
    """
    Leva um banco da primeira versão (agenda única, sem login) para o formato com contas.
    Os registros ficam sem dono até a primeira conta ser criada, que passa a ser a dona.
    """
    copia = f"{caminho_banco()}.backup-{datetime.now():%Y%m%d-%H%M%S}"
    destino = sqlite3.connect(copia)
    try:
        conn.backup(destino)
    finally:
        destino.close()

    conn.execute("PRAGMA foreign_keys = OFF")
    conn.execute("BEGIN IMMEDIATE")
    try:
        conn.execute("ALTER TABLE alunos RENAME TO alunos_antiga")
        conn.execute("ALTER TABLE expediente RENAME TO expediente_antiga")
        # Renomear reescreve as referências de sessoes/evolucoes; por isso elas também são recriadas
        conn.execute("ALTER TABLE sessoes RENAME TO sessoes_antiga")
        conn.execute("ALTER TABLE evolucoes RENAME TO evolucoes_antiga")
        for indice in ("idx_sessoes_data", "idx_sessoes_aluno", "idx_evolucoes_aluno"):
            conn.execute(f"DROP INDEX IF EXISTS {indice}")
        _executar_script(conn)
        for tabela, colunas in {
            "alunos": "id, nome, email, telefone, data_nascimento, objetivo, observacoes, ativo, criado_em",
            "expediente": "dia_semana, inicio, fim",
            "sessoes": "id, aluno_id, data, hora_inicio, hora_fim, tipo, status, observacoes, criado_em",
            "evolucoes": "id, aluno_id, sessao_id, data, peso_kg, gordura_pct, descricao, observacoes, criado_em",
        }.items():
            conn.execute(f"INSERT INTO {tabela} ({colunas}) SELECT {colunas} FROM {tabela}_antiga")
        for tabela in ("evolucoes", "sessoes", "expediente", "alunos"):
            conn.execute(f"DROP TABLE {tabela}_antiga")
        if conn.execute("PRAGMA foreign_key_check").fetchall():
            raise RuntimeError("A migração encontrou registros inconsistentes; nada foi alterado.")
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.execute("PRAGMA foreign_keys = ON")


def _executar_script(conn: sqlite3.Connection) -> None:
    """Executa o schema comando a comando (executescript encerraria a transação)."""
    comando = ""
    for linha in SCHEMA_PATH.read_text(encoding="utf-8").splitlines(keepends=True):
        comando += linha
        if sqlite3.complete_statement(comando):
            conn.execute(comando)
            comando = ""


def inicializar_banco() -> None:
    """Cria as tabelas e atualiza bancos da versão anterior."""
    conn = conectar()
    try:
        colunas = _colunas(conn, "alunos")
        if colunas and "profissional_id" not in colunas:
            _migrar_versao_sem_contas(conn)
        else:
            _executar_script(conn)
            conn.commit()
    finally:
        conn.close()


def get_db():
    """Dependência do FastAPI: abre uma conexão por requisição."""
    conn = conectar()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


# scope="function": o commit acontece ANTES de a resposta sair. Assim, quando o
# navegador recebe "salvo", o dado já está gravado.
Db = Annotated[sqlite3.Connection, Depends(get_db, scope="function")]
