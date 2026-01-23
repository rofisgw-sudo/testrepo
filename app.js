const express = require("express");
const bodyParser = require("body-parser");
const sqlite3 = require("sqlite3").verbose();
const multer = require("multer");
const jwt = require("jsonwebtoken");
const fs = require("fs");

const app = express();
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());

const SECRET = "12345"; // Weak hardcoded secret
const upload = multer({ dest: "uploads/" });

const db = new sqlite3.Database(":memory:");

db.serialize(() => {
  db.run("CREATE TABLE users (id INTEGER, username TEXT, password TEXT, bio TEXT)");
  db.run("INSERT INTO users VALUES (1,'admin','admin123','<b>Admin Bio</b>')");
  db.run("INSERT INTO users VALUES (2,'user','user123','Hello')");
});

// ---------- AUTH (SQL Injection) ----------
app.post("/login", (req, res) => {
  const { username, password } = req.body;
  const q = `SELECT * FROM users WHERE username='${username}' AND password='${password}'`;

  db.get(q, (err, row) => {
    if (row) {
      const token = jwt.sign({ id: row.id }, SECRET);
      res.json({ token });
    } else {
      res.send("Invalid login");
    }
  });
});

// ---------- IDOR ----------
app.get("/profile/:id", (req, res) => {
  const id = req.params.id;
  db.get(`SELECT * FROM users WHERE id=${id}`, (err, row) => {
    res.json(row);
  });
});

// ---------- STORED XSS ----------
app.post("/bio", (req, res) => {
  const { id, bio } = req.body;
  db.run(`UPDATE users SET bio='${bio}' WHERE id=${id}`);
  res.send("Bio updated");
});

app.get("/bio/:id", (req, res) => {
  db.get(`SELECT bio FROM users WHERE id=${req.params.id}`, (err, row) => {
    res.send(row.bio); // No escaping
  });
});

// ---------- REFLECTED XSS ----------
app.get("/search", (req, res) => {
  res.send("Result: " + req.query.q);
});

// ---------- CSRF (No token protection) ----------
app.post("/change-password", (req, res) => {
  const { id, newpass } = req.body;
  db.run(`UPDATE users SET password='${newpass}' WHERE id=${id}`);
  res.send("Password changed");
});

// ---------- INSECURE FILE UPLOAD ----------
app.post("/upload", upload.single("file"), (req, res) => {
  res.send("Uploaded: " + req.file.filename);
});

// ---------- JWT WITHOUT VERIFICATION ----------
app.get("/dashboard", (req, res) => {
  const token = req.headers.authorization;
  const data = jwt.decode(token); // No signature validation
  res.send("Welcome user id: " + data.id);
});

// ---------- DIRECTORY TRAVERSAL ----------
app.get("/read", (req, res) => {
  const file = req.query.file;
  fs.readFile(file, "utf8", (err, data) => {
    res.send(data);
  });
});

// ---------- SERVER ----------
app.listen(3000, () => {
  console.log("Big vulnerable lab running on http://localhost:3000");
});
