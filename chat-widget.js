// ==========================================
// chat-widget.js - النسخة النهائية المحسنة
// ==========================================

(function() {
    // 1. حقن CSS (محسن ومدمج مع الثيم)
    const style = document.createElement('style');
    style.innerHTML = `
        #ai-widget-container { position: fixed; bottom: 25px; right: 25px; z-index: 9999; font-family: 'Changa', sans-serif; direction: rtl; }
        
        .ai-toggle-btn {
            width: 65px; height: 65px; border-radius: 50%; border: none;
            background: linear-gradient(135deg, #2dd4bf, #14b8a6);
            color: #0f172a; cursor: pointer; box-shadow: 0 0 25px rgba(45,212,191,0.5);
            display: flex; align-items: center; justify-content: center; font-size: 30px;
            transition: all 0.3s ease;
        }
        .ai-toggle-btn:hover { transform: scale(1.15) rotate(12deg); }

        .ai-chat-window {
            position: absolute; bottom: 85px; right: 0;
            width: 360px; height: 520px; background: var(--card-bg);
            border: 1px solid var(--border-color); border-radius: 22px;
            box-shadow: 0 25px 60px rgba(0,0,0,0.5); display: flex; flex-direction: column;
            overflow: hidden; opacity: 0; visibility: hidden; transform: scale(0.95) translateY(20px);
            transition: all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
        }
        .ai-chat-window.active { opacity: 1; visibility: visible; transform: scale(1) translateY(0); }

        .ai-header { background: linear-gradient(135deg, var(--primary-color), var(--primary-dark)); padding: 16px 20px; color: white; display: flex; justify-content: space-between; align-items: center; }
        .ai-messages { flex: 1; padding: 18px; overflow-y: auto; background: var(--main-bg); display: flex; flex-direction: column; gap: 12px; }
        
        .msg { max-width: 82%; padding: 12px 16px; border-radius: 14px; font-size: 0.95rem; line-height: 1.5; animation: slideUp 0.3s ease; }
        .msg-bot { background: var(--glass-bg); color: var(--text-main); border-bottom-right-radius: 4px; align-self: flex-start; }
        .msg-user { background: var(--primary-color); color: white; border-bottom-left-radius: 4px; align-self: flex-end; }

        .ai-input-area { padding: 16px; border-top: 1px solid var(--border-color); background: var(--card-bg); display: flex; gap: 10px; }
        .ai-input { flex: 1; padding: 14px 18px; border-radius: 30px; border: 1px solid var(--border-color); background: var(--main-bg); color: var(--text-main); }
        .ai-send-btn { width: 48px; height: 48px; border-radius: 50%; background: var(--secondary-color); color: #0f172a; border: none; cursor: pointer; }

        @keyframes slideUp { from { opacity: 0; transform: translateY(15px); } to { opacity: 1; transform: translateY(0); } }
        
        @media (max-width: 480px) {
            .ai-chat-window { width: calc(100vw - 30px); height: 65vh; }
        }
    `;
    document.head.appendChild(style);

    // 2. بناء الـ HTML
    const container = document.createElement('div');
    container.id = 'ai-widget-container';
    container.innerHTML = `
        <div class="ai-chat-window" id="aiWindow">
            <div class="ai-header">
                <div style="display:flex; align-items:center; gap:10px;">
                    <i class="fas fa-robot" style="font-size:1.3rem;"></i>
                    <div>
                        <h4 style="margin:0; font-size:1.05rem;">المساعد الذكي</h4>
                        <span style="font-size:0.8rem; opacity:0.9;">متصل الآن</span>
                    </div>
                </div>
                <i class="fas fa-times" id="aiCloseBtn" style="cursor:pointer; font-size:1.3rem;"></i>
            </div>
            <div class="ai-messages" id="aiMessages">
                <div class="msg msg-bot">مرحباً! 👋 كيف أقدر أساعدك في رحلتك السياحية اليوم؟</div>
            </div>
            <form class="ai-input-area" id="aiForm">
                <input type="text" class="ai-input" id="aiInput" placeholder="اكتب سؤالك هنا..." autocomplete="off">
                <button type="submit" class="ai-send-btn"><i class="fas fa-paper-plane"></i></button>
            </form>
        </div>
        <button class="ai-toggle-btn" id="aiToggleBtn"><i class="fas fa-comments"></i></button>
    `;
    document.body.appendChild(container);

    // 3. المنطق البرمجي
    const toggleBtn = document.getElementById('aiToggleBtn');
    const closeBtn = document.getElementById('aiCloseBtn');
    const windowEl = document.getElementById('aiWindow');
    const form = document.getElementById('aiForm');
    const input = document.getElementById('aiInput');
    const messages = document.getElementById('aiMessages');

    function toggleChat() {
        windowEl.classList.toggle('active');
        const icon = toggleBtn.querySelector('i');
        icon.classList.toggle('fa-comments');
        icon.classList.toggle('fa-chevron-down');
        if (windowEl.classList.contains('active')) input.focus();
    }

    toggleBtn.addEventListener('click', toggleChat);
    closeBtn.addEventListener('click', toggleChat);

    function addMessage(text, type) {
        const div = document.createElement('div');
        div.className = `msg msg-${type}`;
        div.textContent = text;
        messages.appendChild(div);
        messages.scrollTop = messages.scrollHeight;
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const text = input.value.trim();
        if (!text) return;

        addMessage(text, 'user');
        input.value = '';

        // مؤشر الكتابة
        const loading = document.createElement('div');
        loading.className = 'msg msg-bot';
        loading.innerHTML = '<i class="fas fa-ellipsis-h fa-beat"></i>';
        messages.appendChild(loading);
        messages.scrollTop = messages.scrollHeight;

        try {
            const res = await fetch('/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: text })
            });
            const data = await res.json();
            loading.remove();
            addMessage(data.reply, 'bot');
        } catch (err) {
            loading.remove();
            addMessage("عذراً، حدث خطأ في الاتصال...", 'bot');
        }
    });

    // فتح تلقائي بعد 4 ثوانٍ في الصفحة الرئيسية (اختياري)
    if (window.location.pathname.endsWith('index.html') || window.location.pathname === '/') {
        setTimeout(() => { if (!windowEl.classList.contains('active')) toggleChat(); }, 4500);
    }
})();