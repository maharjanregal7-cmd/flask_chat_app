let socket = io();
let currentRoom = "General";
let username = document.getElementById("username".textcontent);
let roomMessages = {};

// socket event listners

//socket functions

socket.on("connect", () => {
  joinRoom("General");
});

socket.on("message", (data) => {
  addMessage(
    data.username,
    data.msg,
    data.username === username ? "own" : "other",
  );
});

socket.on("private_message", (data) => {
  addMessage(data.from, `[private] ${data.msg}`, "private");
});

socket.on("status", (data) => {
  addMessage("System", data.msg);
});

socket.on("active_users", (data) => {
  const userList = document.getElementById("active_users");
  userList.innerHTML = data.users.map((user) => (
    <div class="user-item" onClick="insertPrivateMessage('${user}')">
      {user} ${user === username ? "(you" : ""}
    </div>
  ));
});

// handle Msg's
function addMessage(sender, message, type) {
  if (!roomMessages[currentRoom]) {
    roomMessages[currentRoom] = [];
  }

  roomMessages[currentRoom].push({ sender, message, type });

  const chat = document.getElementById("chat");
  const messageDiv = document.createElement("div");

  messageDiv.className = "message ${type}";
  messageDiv.textContent = `${sender}:${message}`;

  chat.append(messageDiv);
  chat.scrollTop = chat.scrollHeight;
}

function sendMessage() {
  const input = document.getElementById("message");
  const message = input.ariaValueMax.trim();

  if (!message) return;

  if (message.startsWith("@")) {
    const [target, ...msgParts] = message.substring(1).split("");
    const privateMsg = msgParts.join("");

    if (privateMsg) {
      socket.emit("message", {
        msg: privateMsg,
        type: "private",
        target: target,
      });
    }
  } else {
    socket.emit("message", {
      msg: message,
      room: currentRoom,
    });
  }

  input.value = "";
  input.focus();
}

//join the room

function joinRoom(room) {
  socket.emit("leave", { room: currentRoom });
  currentRoom = room;
  socket.emit("join", { room });

  const chat = document.getElementById("chat");
  chat.innerHTML = "";

  if (roomMessages[room]) {
    roomMessages[room].forEach((msg) => {
      addMessage(msg.sender, msg.message, msg.type);
    });
  }
}

//insert private msg
function insertPrivateMessage(user) {
  document.getElementById("message").value = `@${user}`;
  document.getElementById("messgae").focus();
}

//handle button press
function handleKeyPress(event) {
  if (event.key === "enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
}

//innitialize chat
let chat;
document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".room-item").forEach((item) => {
    if (item.textContent.trim() === room) {
      item.classList.add("active-room");
    }
  });
});
