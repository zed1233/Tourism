const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;   // ← هذا هو التعديل المهم

// ==================== 1. إعدادات أساسية ====================
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// إنشاء مجلد للسجلات
const LOGS_DIR = path.join(__dirname, 'user_logs');
if (!fs.existsSync(LOGS_DIR)) fs.mkdirSync(LOGS_DIR);

// ==================== 📝 نظام التسجيل ====================
function logToUserFile(username, text) {
    const safeUsername = username ? username.replace(/[^a-z0-9\u0600-\u06FF]/gi, '_') : 'unknown';
    const fileName = path.join(LOGS_DIR, `${safeUsername}.txt`);
    const timestamp = new Date().toLocaleString('ar-DZ');
    try { fs.appendFileSync(fileName, `[${timestamp}] ${text}\n`); } catch (err) {}
}

function logToGeneral(text) { logToUserFile('all_visitors', text); }

// ==================== 🚨 المراقبة ====================
app.use((req, res, next) => {
    if (req.url.match(/\.(css|js|jpg|png|ico|json)$/)) return next();
    console.log(`\n🔔 حركة: ${req.method} ${req.url}`);
    next();
});

app.use(express.static(__dirname));

// ==================== 💾 قاعدة البيانات ====================
const DB_FILE = 'db.json';
const getDatabase = () => {
    try {
        if (!fs.existsSync(DB_FILE)) {
            const initialData = { 
                users: [], hotels: [], programs: [], souvenirs: [], 
                bookings: [], messages: [], history: [], visitors: [] 
            };
            fs.writeFileSync(DB_FILE, JSON.stringify(initialData, null, 2));
            return initialData;
        }
        const data = JSON.parse(fs.readFileSync(DB_FILE));
        if (!data.programs) data.programs = []; 
        if (!data.hotels) data.hotels = []; 
        if (!data.souvenirs) data.souvenirs = []; 
        if (!data.bookings) data.bookings = [];
        return data;
    } catch (error) { return { users: [], programs: [], hotels: [], souvenirs: [], bookings: [] }; }
};

function saveDB(data) { 
    try { fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2)); } catch (e) { console.error("خطأ في الحفظ:", e); } 
}

// ==================== 📍 تتبع الزوار ====================
app.post('/api/track-visit', (req, res) => {
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
    const { device, username } = req.body;
    
    if(username) logToUserFile(username, `📍 تواجد: ${device} | IP: ${ip}`);
    else logToGeneral(`📍 زائر جديد | جهاز: ${device} | IP: ${ip}`);
    
    res.json({ status: 'ok' });
});

// ==================== 🔐 المصادقة ====================
app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    const db = getDatabase();
    const user = db.users.find(u => u.username.toLowerCase() === username.toLowerCase() && u.password === password);
    if (user) {
        logToUserFile(username, `✅ دخول ناجح`);
        res.json({ success: true, user });
    } else {
        res.status(401).json({ success: false });
    }
});

app.post('/api/users', (req, res) => {
    const db = getDatabase();
    if (db.users.some(u => u.username === req.body.username)) return res.status(400).json({ success: false });
    db.users.push({ ...req.body, id: Date.now(), role: "user" });
    saveDB(db);
    res.json({ success: true });
});

app.post('/api/profile/update', (req, res) => {
    const { oldUsername, newName, email, phone, newPassword } = req.body;
    const db = getDatabase();
    const idx = db.users.findIndex(u => u.username === oldUsername);
    if (idx === -1) return res.status(404).json({ success: false });
    
    db.users[idx].originalName = newName;
    db.users[idx].email = email;
    db.users[idx].phone = phone;
    if (newPassword) db.users[idx].password = newPassword;
    
    saveDB(db);
    res.json({ success: true, user: db.users[idx] });
});

// ==================== 📦 جلب البيانات ====================
app.get('/api/programs', (req, res) => res.json(getDatabase().programs || []));
app.get('/api/hotels', (req, res) => res.json(getDatabase().hotels || []));
app.get('/api/souvenirs', (req, res) => res.json(getDatabase().souvenirs || []));

// ==================== 📅 الحجوزات ====================
app.post('/api/bookings', (req, res) => {
    console.log("📩 طلب حجز جديد:", req.body.serviceName);
    try {
        const db = getDatabase();
        if (!db.bookings) db.bookings = [];
        
        const newBooking = { 
            ...req.body, 
            id: Date.now(), 
            dateCreated: new Date().toISOString(), 
            isDeleted: false,
            status: 'pending'
        };
        
        db.bookings.push(newBooking);
        saveDB(db);
        
        if (req.body.user) logToUserFile(req.body.user, `📅 حجز جديد: ${req.body.serviceName} (${req.body.type})`);
        
        res.json({ success: true });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false });
    }
});

app.get('/api/bookings', (req, res) => {
    const db = getDatabase();
    const username = req.query.username;
    if (username) res.json((db.bookings || []).filter(b => b.user === username));
    else res.json(db.bookings || []);
});

app.delete('/api/bookings/:id', (req, res) => {
    const id = req.params.id;
    const db = getDatabase();
    const index = db.bookings.findIndex(b => String(b.id) === String(id));
    
    if (index !== -1) {
        db.bookings[index].isDeleted = true;
        saveDB(db);
        if(db.bookings[index].user) logToUserFile(db.bookings[index].user, `🗑️ حذف مؤقت: ${db.bookings[index].serviceName}`);
        res.json({ success: true });
    } else {
        res.status(404).json({ success: false, message: "غير موجود" });
    }
});

app.put('/api/bookings/:id/restore', (req, res) => {
    const id = req.params.id;
    const db = getDatabase();
    const index = db.bookings.findIndex(b => String(b.id) === String(id));
    
    if (index !== -1) {
        db.bookings[index].isDeleted = false;
        saveDB(db);
        res.json({ success: true });
    } else {
        res.status(404).json({ success: false });
    }
});

app.delete('/api/bookings/:id/permanent', (req, res) => {
    const id = req.params.id;
    const db = getDatabase();
    const initialLength = db.bookings.length;
    
    db.bookings = db.bookings.filter(b => String(b.id) !== String(id));
    
    if (db.bookings.length < initialLength) {
        saveDB(db);
        res.json({ success: true });
    } else {
        res.status(404).json({ success: false });
    }
});

// ==================== 📩 الرسائل والشات ====================
app.post('/api/messages', (req, res) => {
    const db = getDatabase();
    if (!db.messages) db.messages = [];
    db.messages.push({ ...req.body, id: Date.now() });
    saveDB(db);
    logToGeneral(`📩 رسالة جديدة من: ${req.body.name}`);
    res.json({ success: true });
});

app.post('/api/chat', (req, res) => {
    const { message } = req.body;
    let reply = "أهلاً بك! أنا هنا لمساعدتك في استكشاف الأغواط. 🌴";
    if(message.includes("فندق")) reply = "لدينا فنادق ممتازة تناسب كل الميزانيات. 🏨";
    else if(message.includes("برنامج")) reply = "البرامج السياحية لدينا تغطي الصحراء والجبال. 🏕️";
    else if(message.includes("سعر")) reply = "الأسعار تنافسية جداً، تصفح العروض للمزيد. 💰";
    
    res.json({ reply: reply, suggestions: [] });
});

// ==================== 📜 السجل (History) ====================
app.get('/api/history', (req, res) => {
    const { username } = req.query;
    const db = getDatabase();
    if (!db.history) return res.json([]);
    res.json(db.history.filter(h => h.username === username));
});

app.post('/api/history', (req, res) => {
    const { username, item } = req.body;
    const db = getDatabase();
    if (!db.history) db.history = [];
    db.history = db.history.filter(h => !(h.username === username && h.item.id === item.id));
    db.history.unshift({ id: Date.now(), username, item, date: new Date().toISOString() });
    
    if(db.history.length > 50) db.history = db.history.slice(0, 50);
    
    saveDB(db);
    res.json({ success: true });
});

// تشغيل السيرفر
app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`✅ النظام جاهز للرفع على Railway`);
});