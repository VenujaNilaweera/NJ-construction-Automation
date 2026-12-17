"""
Make the developer login: run it, type the password when asked, and paste the two lines it prints
into app/services/developer.py (SALT and HASH). Only a salted hash is kept in the code, never the password.

    .venv\Scripts\python make_developer_login.py
"""
import getpass
import hashlib
import secrets

ITERATIONS = 600_000  # must match app/services/developer.py

if __name__ == "__main__":
    password = getpass.getpass("New developer password: ")
    if len(password) < 10 or password != getpass.getpass("Again: "):
        raise SystemExit("Not changed: use at least 10 characters, typed the same twice.")
    salt = secrets.token_bytes(16)
    print(f'SALT = bytes.fromhex("{salt.hex()}")')
    print(f'HASH = bytes.fromhex("{hashlib.pbkdf2_hmac("sha256", password.encode(), salt, ITERATIONS).hex()}")')
