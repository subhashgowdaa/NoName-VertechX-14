from getpass import getpass
from contextlib import closing
from database import init_db, get_connection
from auth_manager import create_user

init_db()

accounts = [
    ("Administrator", "admin@ghostpaper.test",
     "admin", None, None),

    *[
        (f"Trustee {i}", f"trustee{i}@ghostpaper.test",
         "trustee", i, None)
        for i in range(1, 6)
    ],

    ("Centre Controller", "centre1@ghostpaper.test",
     "centre", None, "C001")
]

for name, email, role, trustee_id, centre_id in accounts:

    with closing(get_connection()) as conn:
        existing = conn.execute(
            "SELECT user_id FROM users WHERE email = ?",
            (email,)
        ).fetchone()

    if existing:
        print(f"Already exists: {email}")
        continue

    print(f"\nCreating account: {email}")

    while True:
        password = getpass("Enter password: ")

        if len(password) < 12:
            print("Minimum 12 characters required.")
            continue

        confirm = getpass("Confirm password: ")

        if password != confirm:
            print("Passwords do not match.")
            continue

        break

    create_user(
        name, email, password, role,
        trustee_id=trustee_id,
        centre_id=centre_id
    )

    print(f"SUCCESS: {email} created")

print("\nSUCCESS: Account provisioning completed")
