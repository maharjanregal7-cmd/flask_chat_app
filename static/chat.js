let socket = io();
let currentRoom = "general";
let username = document.getElementById("username").textContent;
let roomMessages = {};

// socket event listeners

// socket functions

socket.on("connect", () => {
  joinRoom("general");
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
  userList.innerHTML = data.users
    .map(
      (user) =>
        `<div class="user-item" onclick="insertPrivateMessage('${user}')">
          ${user}${user === username ? " (you)" : ""}
        </div>`,
    )
    .join("");
});

// handle messages
function addMessage(sender, message, type) {
  if (!roomMessages[currentRoom]) {
    roomMessages[currentRoom] = [];
  }

  roomMessages[currentRoom].push({ sender, message, type });

  const chat = document.getElementById("chat");
  const messageDiv = document.createElement("div");

  messageDiv.className = `message ${type}`;
  messageDiv.textContent = `${sender}: ${message}`;

  chat.append(messageDiv);
  chat.scrollTop = chat.scrollHeight;
}

function sendMessage() {
  const input = document.getElementById("message");
  const message = input.value.trim();

  if (!message) return;

  if (message.startsWith("@")) {
    const parts = message.slice(1).split(" ");
    const target = parts.shift();
    const privateMsg = parts.join(" ").trim();

    if (target && privateMsg) {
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

// join the room

function joinRoom(room) {
  socket.emit("leave", { room: currentRoom });
  currentRoom = room;
  socket.emit("join", { room });

  document.querySelectorAll(".room-item").forEach((item) => {
    item.classList.toggle("active-room", item.textContent.trim() === room);
  });

  const chat = document.getElementById("chat");
  chat.innerHTML = "";

  if (roomMessages[room]) {
    roomMessages[room].forEach((msg) => {
      addMessage(msg.sender, msg.message, msg.type);
    });
  }
}

// insert private msg
function insertPrivateMessage(user) {
  const input = document.getElementById("message");
  input.value = `@${user} `;
  input.focus();
}

// handle button press
function handleKeyPress(event) {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
}