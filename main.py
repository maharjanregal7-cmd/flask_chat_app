import os
import random
import logging
from datetime import datetime
from typing import Dict
from flask import Flask, render_template, request, session
from flask_socketio import SocketIO, emit, join_room, leave_room
from werkzeug.middleware.proxy_fix import ProxyFix

# logging
logging.basicConfig(
    level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)


class config:
    SECRET_KEY = os.environ.get("SECRET_KEY") or os.urandom(24)
    DEBUG = os.environ.get("FLASK_DEBUG", "").lower() in ("true", "t", "1")
    CORS_ORIGIN = os.environ.get("CORS_ORIGINS", "*")

    # group chats
    CHAT_ROOMS = ["general", "student", "teacher", "administration", "council"]


app = Flask(__name__)
app.config.from_object(config)

# handle reverse proxy
app.wsgi_app = ProxyFix(app.wsgi_app, x_proto=1, x_host=1)

# setup the socket
socketIO = SocketIO(
    app,
    cors_allowed_origins=app.config.get("CORS_ORIGINS"),
    logger=True,
    engineio_logger=True,
)


# database
active_users: Dict[str, dict] = {}


# make a user
def generate_guest_username() -> str:
    timestamp = datetime.now().strftime("%H%M")
    return f"Guest{timestamp}{random.randint(1000, 9999)}"


@app.route("/")
def home():
    if "username" not in session:
        session["username"] = generate_guest_username()
        logger.info(f"new user session made: {session['username']}")

    return render_template(
        "index.html", username=session["username"], rooms=app.config["CHAT_ROOMS"]
    )


# data connect
@socketIO.event
def connect():
    try:
        if "username" not in session:
            session["username"] = generate_guest_username()

        active_users[request.sid] = {
            "username": session["username"],
            "connected_at": datetime.now().isoformat(),
        }

        emit(
            "active_users",
            {"users": [user["username"] for user in active_users.values()]},
            broadcast=True,
        )
        logger.info(f"user connected {session['username']}")

    except Exception as e:
        logger.error(f"connection error:{str(e)}")
        return False


# disconnect from session
@socketIO.event
def disconnect():
    try:
        if request.sid in active_users:
            username = active_users[request.sid]["username"]
            del active_users[request.sid]

            emit(
                "active_users",
                {"users": [user["username"] for user in active_users.values()]},
                broadcast=True,
            )
            logger.info(f"user disconnected, {username}")

    except Exception as e:
        logger.error(f"Disconnected error : {str(e)}")


@socketIO.on("join")
def on_join(data: dict):
    try:
        username = session["username"]
        room = data["room"]

        if room not in app.config["CHAT_ROOMS"]:
            logger.warning("room is not available")
            return

        join_room(room)
        active_users[request.sid]["room"] = room

        emit(
            "status",
            {
                "msg": f"{username} has joined",
                "type": "join",
                "timestamp": datetime.now().isoformat(),
            },
            room=room,
        )

    except Exception as e:
        logger.error(f"room join failed,{str(e)}")


@socketIO.on("leave")
def on_leave(data: dict):
    try:
        username = session["username"]
        room = data["room"]

        leave_room(room)
        if request.sid in active_users:
            active_users[request.sid].pop("room", None)

        emit(
            "status",
            {
                "msg": f"{username} has left the room",
                "type": "leave",
                "timestamp": datetime.now().isoformat(),
            },
            room=room,
        )

        logger.info(f"user {username} has left the room")
    except Exception as e:
        logger.error(f"room error,{str(e)}")


@socketIO.on("message")
def handle_message(data: dict):
    try:
        username = session["username"]
        room = data.get("room", "general")
        msg_type = data.get("type", "message")
        message = data.get("msg", "").strip()

        if not message:
            return

        timestamp = datetime.now().isoformat()

        if msg_type == "private":
            target_user = data.get("target")
            if not target_user:
                return

            for sid, user_data in active_users.items():
                if user_data["username"] == target_user:
                    payload = {
                        "msg": message,
                        "from": username,
                        "to": target_user,
                        "timestamp": timestamp,
                    }
                    emit("private_message", payload, room=sid)
                    emit("private_message", payload, room=request.sid)
                    return

            emit(
                "status",
                {
                    "msg": f"{target_user} is not online",
                    "type": "error",
                    "timestamp": timestamp,
                },
                room=request.sid,
            )
            return

        if room not in app.config["CHAT_ROOMS"]:
            logger.warning("room is not available")
            return

        emit(
            "message",
            {
                "msg": message,
                "username": username,
                "room": room,
                "timestamp": timestamp,
            },
            room=room,
        )

    except Exception as e:
        logger.error(f"message error: {str(e)}")


if __name__ == "__main__":
    socketIO.run(
        app,
        host=os.environ.get("HOST", "0.0.0.0"),
        port=int(os.environ.get("PORT", 5000)),
        debug=app.config.get("DEBUG", False),
    )
