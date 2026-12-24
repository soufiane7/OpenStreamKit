"""Forward a message from a local bot or try one from a terminal."""
import getpass
import json
import os
import sys
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


def forward(user, message, token):
    port = int(os.environ.get("PORT", "4178"))
    request = Request(
        f"http://127.0.0.1:{port}/api/chat",
        data=json.dumps({"user": user, "message": message}).encode(),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
        method="POST",
    )
    with urlopen(request, timeout=4) as response:
        return json.load(response)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("Usage: python3 examples/chat.py USER MESSAGE")
    secret = os.environ.get("OPENSTREAMKIT_TOKEN") or getpass.getpass("Session token: ")
    try:
        print(forward(sys.argv[1], sys.argv[2], secret))
    except HTTPError as error:
        sys.exit(f"HTTP {error.code}: {error.read().decode()}")
    except URLError:
        sys.exit("Cannot reach OpenStreamKit. Check the server and PORT.")
