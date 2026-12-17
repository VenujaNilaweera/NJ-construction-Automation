"""Connection to the local MySQL database."""
from contextlib import contextmanager

import keyring
import pymysql
from pymysql.cursors import DictCursor


class DatabaseError(RuntimeError):
    """The database cannot be used. The message is shown to the operator."""


@contextmanager
def cursor():
    """Open a connection, let the caller use it, save the changes, close it."""
    try:
        connection = pymysql.connect(
            host="127.0.0.1",          # this PC
            user="nj_app",             # the app's login, not root
            password=keyring.get_password("NJ Automation", "database") or "",
            database="nj_bms",
            cursorclass=DictCursor,    # each row comes back as {column: value}
            connect_timeout=4,
        )
    except pymysql.MySQLError as exc:
        raise DatabaseError("Cannot reach the database. Is the MySQL service running?") from exc
    try:
        with connection.cursor() as cur:
            yield cur
        connection.commit()        # save
    except pymysql.MySQLError as exc:
        raise DatabaseError("The database reported an error, see backend.log") from exc
    finally:
        connection.close()


# Runs only when you test this file by itself
if __name__ == "__main__":
    with cursor() as cur:
        cur.execute("SHOW TABLES")
        for row in cur.fetchall():
            print(row)
