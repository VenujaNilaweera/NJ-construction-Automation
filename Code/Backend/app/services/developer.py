"""
The developer login: a username and password that only the developer knows. It opens the high-level tools
(connection setup, resets, restart) that a normal admin does not see.

Only a salted hash of the password is kept here, never the password. To change the password, run
`.venv\Scripts\python make_developer_login.py` and paste the two lines it prints over SALT and HASH.
The name is not a secret. It is not in the users list, and no normal user can be given this name.
"""
import hashlib
import hmac

NAME = "VenusDV"
ITERATIONS = 600_000
SALT = bytes.fromhex("13e88f49372994181d775a25f2608437")
HASH = bytes.fromhex("ce66ed6c09703dea9416920558a6b990c497ef4c1d7b76be655087da86f1dfe4")


def is_developer_name(name: str) -> bool:
    return name.strip().lower() == NAME.lower()


def check(password: str) -> bool:
    """Is this the developer password? Takes the same time whether it is right or wrong."""
    return hmac.compare_digest(hashlib.pbkdf2_hmac("sha256", password.encode(), SALT, ITERATIONS), HASH)
