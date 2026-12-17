"""
Forgot the admin PIN, or the login file is damaged? On the server PC, in the Backend folder:
    .venv\\Scripts\\python -m app.reset_logins
Then restart the backend and create the first admin again. It needs this PC's Windows login.
"""
from app.config import Config
from app.services.accounts import Accounts

if __name__ == "__main__":
    if input("Delete ALL logins? Type yes: ").strip().lower() == "yes":
        Accounts(Config().data_dir).reset()
        print("Done. Restart the PC or the backend, then create the first admin in the app.")
