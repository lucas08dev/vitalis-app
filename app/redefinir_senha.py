"""Redefine a senha de uma conta, por quem tem acesso ao computador da API.

Uso: python -m app.redefinir_senha email@exemplo.com
"""
import sys
from getpass import getpass

from app.auth import gerar_hash
from app.database import conectar

if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    senha = getpass("Nova senha (mínimo 8 caracteres): ")
    if len(senha) < 8 or senha != getpass("Repita a senha: "):
        sys.exit("As senhas não coincidem ou são curtas demais.")
    with conectar() as db:
        prof = db.execute("SELECT id FROM profissionais WHERE email = ?", (sys.argv[1],)).fetchone()
        if prof is None:
            sys.exit("Conta não encontrada.")
        db.execute("UPDATE profissionais SET senha_hash = ? WHERE id = ?", (gerar_hash(senha), prof["id"]))
        db.execute("DELETE FROM acessos WHERE profissional_id = ?", (prof["id"],))
    print("Senha alterada. Os acessos abertos foram encerrados.")
