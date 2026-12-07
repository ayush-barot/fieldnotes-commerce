"""Promote an already registered user using operator-only database access."""
import argparse
from sqlalchemy import select
from .db import Session, User

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("email")
    args = parser.parse_args()
    with Session.begin() as db:
        user = db.scalar(select(User).where(User.email == args.email.strip().lower()))
        if not user:
            parser.exit(1, "Register this email first.\n")
        user.role = "admin"
    print("Administrator role granted.")
