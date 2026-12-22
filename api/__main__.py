import os

import uvicorn

from api.app import create_app, port
from api.storage import database, initialise

if __name__ == "__main__":
    os.umask(0o077)
    db = database()
    initialise(db)
    app_port = port()
    uvicorn.run(
        create_app(db, app_port=app_port),
        host="127.0.0.1",
        port=app_port,
        access_log=False,
        proxy_headers=False,
        server_header=False,
    )
