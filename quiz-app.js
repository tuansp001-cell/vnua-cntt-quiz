(function () {
    const CFG = window.SUBJECT_CONFIG;
    if (!CFG) return;

    const TOPICS = CFG.topics;
    const QUESTIONS = CFG.questions;
    const STORAGE_KEY = CFG.storageKey;

    function escHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    const app = {
        state: {
            view: 'dashboard', // 'dashboard' | 'quiz' | 'result' | 'search' | 'cheatsheet'
            mode: 'topic',     // 'topic' | 'exam' | 'wrong' | 'bookmark'
            tagFilter: 'all',  // 'all' | 'tc'
            currentTopicId: null,
            quizList: [],
            currentIndex: 0,
            userAnswers: {},
            timerInterval: null,
            timeLeft: 0,
            showNavGrid: false,
            showChapterTips: false,
            progress: {
                correctIds: [],
                wrongIds: [],
                bookmarkIds: [],
                darkMode: false
            }
        },

        getFilteredPool() {
            if (CFG.hasTags && this.state.tagFilter === 'tc') {
                return QUESTIONS.filter(q => q.tag === 'tc');
            }
            return QUESTIONS;
        },

        init() {
            try {
                const saved = localStorage.getItem(STORAGE_KEY);
                if (saved) {
                    this.state.progress = { ...this.state.progress, ...JSON.parse(saved) };
                }
            } catch (e) {
                console.warn('Không thể tải localStorage:', e);
            }
            this.applyTheme();
            this.render();
        },

        saveProgress() {
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state.progress));
            } catch (e) {
                console.warn('Không thể lưu localStorage:', e);
            }
        },

        applyTheme() {
            const html = document.documentElement;
            const btn = document.getElementById('themeToggleBtn');
            if (this.state.progress.darkMode) {
                html.classList.add('dark');
                if (btn) btn.innerHTML = `<svg class="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"></path></svg>`;
            } else {
                html.classList.remove('dark');
                if (btn) btn.innerHTML = `<svg class="w-5 h-5 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"></path></svg>`;
            }
        },

        toggleDarkMode() {
            this.state.progress.darkMode = !this.state.progress.darkMode;
            this.saveProgress();
            this.applyTheme();
        },

        setTagFilter(val) {
            this.state.tagFilter = val;
            this.render();
        },

        showToast(msg) {
            const toast = document.getElementById('toast');
            toast.textContent = msg;
            toast.classList.remove('hidden');
            clearTimeout(this._toastTimer);
            this._toastTimer = setTimeout(() => toast.classList.add('hidden'), 2600);
        },

        openShareModal() {
            const modal = document.getElementById('shareModal');
            modal.classList.remove('hidden');
            modal.classList.add('flex');
        },

        closeShareModal() {
            const modal = document.getElementById('shareModal');
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        },

        copyShareLink() {
            const text = window.location.href;
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text).then(() => {
                    this.showToast('Đã sao chép đường dẫn!');
                }).catch(() => this._fallbackCopy(text));
            } else {
                this._fallbackCopy(text);
            }
        },

        _fallbackCopy(text) {
            const el = document.createElement('textarea');
            el.value = text;
            el.style.position = 'fixed';
            el.style.opacity = '0';
            document.body.appendChild(el);
            el.focus();
            el.select();
            try {
                document.execCommand('copy');
                this.showToast('Đã sao chép đường dẫn!');
            } catch (err) {
                this.showToast('Không thể sao chép tự động.');
            }
            document.body.removeChild(el);
        },

        stopTimer() {
            if (this.state.timerInterval) {
                clearInterval(this.state.timerInterval);
                this.state.timerInterval = null;
            }
        },

        navigate(view) {
            this.stopTimer();
            this.state.showNavGrid = false;
            this.state.showChapterTips = false;
            this.state.view = view;
            window.scrollTo({ top: 0, behavior: 'smooth' });
            this.render();
        },

        startTopic(topicId) {
            this.stopTimer();
            const pool = this.getFilteredPool();
            const list = pool.filter(q => q.topicId === topicId);
            if (list.length === 0) {
                this.showToast('Không có câu hỏi nào trong mục này.');
                return;
            }
            this.state.mode = 'topic';
            this.state.currentTopicId = topicId;
            this.state.quizList = list;
            this.state.currentIndex = 0;
            this.state.userAnswers = {};
            this.state.showNavGrid = false;
            this.state.showChapterTips = false;
            this.state.view = 'quiz';
            window.scrollTo({ top: 0, behavior: 'smooth' });
            this.render();
        },

        startExam(count) {
            this.stopTimer();
            const pool = this.getFilteredPool();
            const shuffled = [...pool].sort(() => Math.random() - 0.5);
            this.state.quizList = shuffled.slice(0, Math.min(count, pool.length));
            this.state.mode = 'exam';
            this.state.currentIndex = 0;
            this.state.userAnswers = {};
            this.state.showNavGrid = false;
            this.state.showChapterTips = false;
            this.state.timeLeft = this.state.quizList.length * 45;
            this.state.view = 'quiz';
            window.scrollTo({ top: 0, behavior: 'smooth' });

            this.state.timerInterval = setInterval(() => {
                this.state.timeLeft--;
                const timerEl = document.getElementById('examTimer');
                if (timerEl) timerEl.textContent = this.formatTime(this.state.timeLeft);
                if (this.state.timeLeft <= 0) {
                    this.stopTimer();
                    this.finishQuiz();
                }
            }, 1000);
            this.render();
        },

        startReviewWrong() {
            const wrongIds = this.state.progress.wrongIds;
            if (wrongIds.length === 0) {
                this.showToast('Tuyệt vời! Bạn chưa có câu làm sai nào.');
                return;
            }
            this.stopTimer();
            this.state.mode = 'wrong';
            this.state.quizList = QUESTIONS.filter(q => wrongIds.includes(q.id));
            this.state.currentIndex = 0;
            this.state.userAnswers = {};
            this.state.showNavGrid = false;
            this.state.showChapterTips = false;
            this.state.view = 'quiz';
            window.scrollTo({ top: 0, behavior: 'smooth' });
            this.render();
        },

        startReviewBookmarks() {
            const bmIds = this.state.progress.bookmarkIds;
            if (bmIds.length === 0) {
                this.showToast('Chưa có câu hỏi nào được đánh dấu.');
                return;
            }
            this.stopTimer();
            this.state.mode = 'bookmark';
            this.state.quizList = QUESTIONS.filter(q => bmIds.includes(q.id));
            this.state.currentIndex = 0;
            this.state.userAnswers = {};
            this.state.showNavGrid = false;
            this.state.showChapterTips = false;
            this.state.view = 'quiz';
            window.scrollTo({ top: 0, behavior: 'smooth' });
            this.render();
        },

        formatTime(sec) {
            const m = Math.floor(sec / 60).toString().padStart(2, '0');
            const s = (sec % 60).toString().padStart(2, '0');
            return `${m}:${s}`;
        },

        selectAnswer(qId, optIndex) {
            if (this.state.mode !== 'exam' && this.state.userAnswers[qId] !== undefined) return;
            this.state.userAnswers[qId] = optIndex;
            const q = QUESTIONS.find(item => item.id === qId);
            if (q && this.state.mode !== 'exam') {
                this.recordResult(qId, optIndex === q.ans);
            }
            this.render();
        },

        recordResult(qId, isCorrect) {
            const p = this.state.progress;
            if (isCorrect) {
                if (!p.correctIds.includes(qId)) p.correctIds.push(qId);
                p.wrongIds = p.wrongIds.filter(id => id !== qId);
            } else {
                if (!p.wrongIds.includes(qId)) p.wrongIds.push(qId);
                p.correctIds = p.correctIds.filter(id => id !== qId);
            }
            this.saveProgress();
        },

        toggleBookmark(qId) {
            const p = this.state.progress;
            if (p.bookmarkIds.includes(qId)) {
                p.bookmarkIds = p.bookmarkIds.filter(id => id !== qId);
                this.showToast('Đã bỏ đánh dấu câu hỏi.');
            } else {
                p.bookmarkIds.push(qId);
                this.showToast('Đã lưu vào mục Câu khó (Bookmark)!');
            }
            this.saveProgress();
            this.render();
        },

        toggleNavGrid() {
            this.state.showNavGrid = !this.state.showNavGrid;
            this.render();
        },

        toggleChapterTips() {
            this.state.showChapterTips = !this.state.showChapterTips;
            this.render();
        },

        jumpTo(index) {
            if (index >= 0 && index < this.state.quizList.length) {
                this.state.currentIndex = index;
                this.state.showNavGrid = false;
                this.state.showChapterTips = false;
                window.scrollTo({ top: 0, behavior: 'smooth' });
                this.render();
            }
        },

        nextQuestion() {
            if (this.state.currentIndex < this.state.quizList.length - 1) {
                this.state.currentIndex++;
                this.state.showChapterTips = false;
                window.scrollTo({ top: 0, behavior: 'smooth' });
                this.render();
            } else {
                this.finishQuiz();
            }
        },

        prevQuestion() {
            if (this.state.currentIndex > 0) {
                this.state.currentIndex--;
                this.state.showChapterTips = false;
                window.scrollTo({ top: 0, behavior: 'smooth' });
                this.render();
            }
        },

        finishQuiz() {
            this.stopTimer();
            if (this.state.mode === 'exam') {
                this.state.quizList.forEach(q => {
                    const ans = this.state.userAnswers[q.id];
                    if (ans !== undefined) {
                        this.recordResult(q.id, ans === q.ans);
                    }
                });
            }
            this.state.view = 'result';
            window.scrollTo({ top: 0, behavior: 'smooth' });
            this.render();
        },

        resetProgress() {
            if (this._confirmReset) {
                this.state.progress = {
                    correctIds: [],
                    wrongIds: [],
                    bookmarkIds: [],
                    darkMode: this.state.progress.darkMode
                };
                this.saveProgress();
                this._confirmReset = false;
                this.showToast('Đã đặt lại toàn bộ tiến độ ôn tập.');
                this.render();
            } else {
                this._confirmReset = true;
                this.showToast('Nhấn thêm 1 lần nữa để xác nhận xóa tiến độ.');
                setTimeout(() => { this._confirmReset = false; }, 3500);
            }
        },

        render() {
            const main = document.getElementById('mainContent');
            if (this.state.view === 'dashboard') main.innerHTML = this.viewDashboard();
            else if (this.state.view === 'quiz') main.innerHTML = this.viewQuiz();
            else if (this.state.view === 'result') main.innerHTML = this.viewResult();
            else if (this.state.view === 'search') main.innerHTML = this.viewSearch();
            else if (this.state.view === 'cheatsheet') main.innerHTML = this.viewCheatsheet();
        },

        viewDashboard() {
            const p = this.state.progress;
            const pool = this.getFilteredPool();
            const poolIds = new Set(pool.map(q => q.id));
            const totalQ = pool.length;
            const doneCorrect = p.correctIds.filter(id => poolIds.has(id)).length;
            const doneCount = new Set([
                ...p.correctIds.filter(id => poolIds.has(id)),
                ...p.wrongIds.filter(id => poolIds.has(id))
            ]).size;
            const accuracy = doneCount > 0 ? Math.round((doneCorrect / doneCount) * 100) : 0;
            const tcCount = CFG.hasTags ? QUESTIONS.filter(q => q.tag === 'tc').length : 0;

            return `
            <div class="space-y-5 fade-in">
                <!-- Thống kê tổng quan -->
                <div class="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
                    <div class="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-sm">
                        <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Đã làm</p>
                        <p class="text-2xl font-bold text-slate-900 dark:text-white mt-1">${doneCount}<span class="text-sm font-normal text-slate-400">/${totalQ}</span></p>
                    </div>
                    <div class="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-sm">
                        <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Tỷ lệ đúng</p>
                        <p class="text-2xl font-bold text-brand-600 dark:text-brand-400 mt-1">${accuracy}%</p>
                    </div>
                    <div onclick="app.startReviewWrong()" class="cursor-pointer bg-white dark:bg-slate-800 p-4 rounded-2xl border border-rose-200/80 dark:border-rose-900/50 hover:border-rose-400 transition shadow-sm">
                        <p class="text-xs font-medium text-rose-600 dark:text-rose-400">Cần ôn lại (Sai)</p>
                        <p class="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1">${p.wrongIds.length}</p>
                    </div>
                    <div onclick="app.startReviewBookmarks()" class="cursor-pointer bg-white dark:bg-slate-800 p-4 rounded-2xl border border-amber-200/80 dark:border-amber-900/50 hover:border-amber-400 transition shadow-sm">
                        <p class="text-xs font-medium text-amber-600 dark:text-amber-400">Câu đã đánh dấu</p>
                        <p class="text-2xl font-bold text-amber-500 mt-1">${p.bookmarkIds.length}</p>
                    </div>
                </div>

                <!-- Chế độ Thi thử ngẫu nhiên -->
                <div class="bg-gradient-to-br from-brand-600 to-brand-800 rounded-2xl p-5 sm:p-6 text-white shadow-md">
                    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                            <h2 class="text-lg sm:text-xl font-bold">Thi thử ngẫu nhiên</h2>
                            <p class="text-white/85 text-xs sm:text-sm mt-1">Trộn đều ${TOPICS.length} chương${CFG.hasTags && this.state.tagFilter === 'tc' ? ' (chỉ câu Tiêu chuẩn)' : ''}, có đồng hồ đếm ngược & mẹo nhớ ngay khi xem kết quả.</p>
                        </div>
                        <div class="flex flex-wrap gap-2">
                            <button onclick="app.startExam(20)" class="px-4 py-2.5 bg-white text-brand-700 font-semibold rounded-xl text-sm hover:bg-brand-50 transition shadow-sm">20 câu</button>
                            <button onclick="app.startExam(40)" class="px-4 py-2.5 bg-white/20 hover:bg-white/30 text-white font-semibold rounded-xl text-sm transition backdrop-blur-sm">40 câu</button>
                            <button onclick="app.startExam(60)" class="px-4 py-2.5 bg-white/20 hover:bg-white/30 text-white font-semibold rounded-xl text-sm transition backdrop-blur-sm">60 câu</button>
                        </div>
                    </div>
                </div>

                <!-- Thẻ mở nhanh Sổ tay Mẹo nhớ trước giờ thi -->
                <div onclick="app.navigate('cheatsheet')" class="cursor-pointer bg-amber-50/90 dark:bg-amber-950/30 hover:bg-amber-100/80 dark:hover:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 rounded-2xl p-4 flex items-center justify-between gap-3 transition shadow-sm">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 shrink-0 rounded-xl bg-amber-500 text-white flex items-center justify-center text-lg shadow-sm">💡</div>
                        <div>
                            <h3 class="font-bold text-sm text-amber-950 dark:text-amber-200">Sổ tay Mẹo nhớ nhanh (${TOPICS.length} chương)</h3>
                            <p class="text-xs text-amber-800/85 dark:text-amber-300/80 mt-0.5">Tóm gọn mốc số, từ khóa chốt & bẫy hay nhầm — lướt nhanh 2 phút là nhớ!</p>
                        </div>
                    </div>
                    <svg class="w-5 h-5 shrink-0 text-amber-600 dark:text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path></svg>
                </div>

                ${CFG.hasTags ? `
                <!-- Bộ lọc câu Tiêu chuẩn / Tất cả -->
                <div class="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-800 px-3.5 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
                    <span class="text-xs font-medium text-slate-500 dark:text-slate-400">Chế độ lọc câu hỏi:</span>
                    <div class="flex gap-1.5">
                        <button onclick="app.setTagFilter('all')" class="px-3 py-1.5 rounded-xl text-xs font-semibold transition ${this.state.tagFilter === 'all' ? 'bg-brand-600 text-white shadow-sm' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}">
                            Tất cả (${QUESTIONS.length})
                        </button>
                        <button onclick="app.setTagFilter('tc')" class="px-3 py-1.5 rounded-xl text-xs font-semibold transition ${this.state.tagFilter === 'tc' ? 'bg-brand-600 text-white shadow-sm' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}">
                            Chỉ Tiêu chuẩn (${tcCount})
                        </button>
                    </div>
                </div>` : ''}

                <!-- Danh sách Chương -->
                <div>
                    <div class="flex items-center justify-between mb-3">
                        <h2 class="font-bold text-base sm:text-lg text-slate-900 dark:text-white">Luyện tập theo ${TOPICS.length} Chương</h2>
                        <button onclick="app.resetProgress()" class="text-xs text-slate-400 hover:text-rose-500 transition">Đặt lại tiến độ</button>
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                        ${TOPICS.map(topic => {
                            const topicQs = pool.filter(q => q.topicId === topic.id);
                            const correctInTopic = topicQs.filter(q => p.correctIds.includes(q.id)).length;
                            const percent = topicQs.length > 0 ? Math.round((correctInTopic / topicQs.length) * 100) : 0;
                            return `
                            <div onclick="app.startTopic(${topic.id})" class="group cursor-pointer bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 hover:border-brand-500 dark:hover:border-brand-500 transition shadow-sm flex flex-col justify-between">
                                <div>
                                    <div class="flex items-center justify-between gap-2 mb-2">
                                        <span class="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-brand-50 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300">Chương ${topic.id}</span>
                                        <span class="text-[11px] text-slate-400">${topic.range}</span>
                                    </div>
                                    <h3 class="font-semibold text-sm text-slate-800 dark:text-slate-100 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition line-clamp-2">${escHtml(topic.name)}</h3>
                                </div>
                                <div class="mt-4">
                                    <div class="flex justify-between text-xs mb-1.5">
                                        <span class="text-slate-500 dark:text-slate-400">Hoàn thành ${correctInTopic}/${topicQs.length} câu</span>
                                        <span class="font-semibold text-brand-600 dark:text-brand-400">${percent}%</span>
                                    </div>
                                    <div class="w-full h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                                        <div class="h-full bg-brand-500 rounded-full transition-all duration-500" style="width: ${percent}%"></div>
                                    </div>
                                </div>
                            </div>`;
                        }).join('')}
                    </div>
                </div>
            </div>`;
        },

        viewCheatsheet() {
            return `
            <div class="max-w-3xl mx-auto space-y-4 fade-in">
                <div class="flex items-center justify-between gap-2 bg-white dark:bg-slate-800 px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
                    <button onclick="app.navigate('dashboard')" class="flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-brand-600">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"></path></svg>
                        Quay lại
                    </button>
                    <h2 class="text-sm sm:text-base font-bold text-slate-900 dark:text-white">💡 Sổ tay Mẹo nhớ nhanh</h2>
                    <span class="text-xs text-slate-400">${TOPICS.length} chương</span>
                </div>

                <div class="space-y-3">
                    ${TOPICS.map(topic => `
                    <div class="bg-white dark:bg-slate-800 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
                        <div class="flex items-center justify-between gap-2 mb-3">
                            <div>
                                <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-brand-50 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300">Chương ${topic.id}</span>
                                <h3 class="font-bold text-sm sm:text-base text-slate-900 dark:text-white mt-1.5">${escHtml(topic.name)}</h3>
                            </div>
                            <button onclick="app.startTopic(${topic.id})" class="shrink-0 px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold transition">
                                Luyện ngay
                            </button>
                        </div>
                        <ul class="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                            ${(topic.tips || []).map(tip => `
                            <li class="flex items-start gap-2 bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-800/40 rounded-xl px-3 py-2">
                                <span class="text-amber-500 font-bold shrink-0">•</span>
                                <span class="leading-relaxed">${escHtml(tip)}</span>
                            </li>`).join('')}
                        </ul>
                    </div>`).join('')}
                </div>
            </div>`;
        },

        viewQuiz() {
            const q = this.state.quizList[this.state.currentIndex];
            if (!q) return '';
            const total = this.state.quizList.length;
            const userAns = this.state.userAnswers[q.id];
            const isAnswered = userAns !== undefined;
            const isCorrect = isAnswered && userAns === q.ans;
            const isBookmarked = this.state.progress.bookmarkIds.includes(q.id);
            const isExam = this.state.mode === 'exam';
            const topic = TOPICS.find(t => t.id === q.topicId);
            const letters = ['A', 'B', 'C', 'D'];
            const chapterTips = (topic && topic.tips) ? topic.tips : [];

            return `
            <div class="max-w-3xl mx-auto space-y-4 fade-in">
                <!-- Thanh trạng thái Quiz -->
                <div class="flex items-center justify-between gap-2 bg-white dark:bg-slate-800 px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
                    <button onclick="app.navigate('dashboard')" class="flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-brand-600">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"></path></svg>
                        Thoát
                    </button>
                    <button onclick="app.toggleNavGrid()" class="flex items-center gap-1 text-sm font-bold text-slate-800 dark:text-white px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition" title="Chọn nhanh câu hỏi">
                        <span>Câu ${this.state.currentIndex + 1} / ${total}</span>
                        <svg class="w-4 h-4 text-slate-400 transition-transform ${this.state.showNavGrid ? 'rotate-180' : ''}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
                    </button>
                    ${isExam ? `
                    <div class="flex items-center gap-1.5 text-sm font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-900/30 px-2.5 py-1 rounded-lg">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                        <span id="examTimer">${this.formatTime(this.state.timeLeft)}</span>
                    </div>` : `
                    <button onclick="app.toggleBookmark(${q.id})" class="p-1.5 rounded-lg transition ${isBookmarked ? 'text-amber-500 bg-amber-50 dark:bg-amber-900/30' : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700'}" title="Đánh dấu câu khó">
                        <svg class="w-5 h-5" fill="${isBookmarked ? 'currentColor' : 'none'}" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"></path></svg>
                    </button>`}
                </div>

                ${this.state.showNavGrid ? `
                <div class="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm fade-in">
                    <div class="grid grid-cols-7 sm:grid-cols-10 gap-1.5 max-h-52 overflow-y-auto">
                        ${this.state.quizList.map((item, i) => {
                            const ans = this.state.userAnswers[item.id];
                            let cls = 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300';
                            if (i === this.state.currentIndex) cls = 'bg-brand-600 text-white ring-2 ring-brand-300';
                            else if (ans !== undefined) {
                                if (isExam) cls = 'bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300';
                                else if (ans === item.ans) cls = 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300';
                                else cls = 'bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300';
                            }
                            return `<button onclick="app.jumpTo(${i})" class="h-8 rounded-lg text-xs font-semibold transition ${cls}">${i + 1}</button>`;
                        }).join('')}
                    </div>
                </div>` : ''}

                <!-- Thanh tiến độ câu hỏi -->
                <div class="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                    <div class="h-full bg-brand-500 transition-all duration-300" style="width: ${((this.state.currentIndex + 1) / total) * 100}%"></div>
                </div>

                <!-- Thẻ câu hỏi -->
                <div class="bg-white dark:bg-slate-800 p-5 sm:p-7 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
                    <div class="flex flex-wrap items-center gap-2 mb-3">
                        <span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">Chương ${topic ? topic.id : q.topicId}</span>
                        <span class="text-[11px] text-slate-400">Câu gốc #${q.id}</span>
                        ${CFG.hasTags && q.tag ? `
                        <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full ${q.tag === 'tc' ? 'bg-brand-50 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300' : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400'}">
                            ${q.tag === 'tc' ? 'Tiêu chuẩn' : 'Bổ sung'}
                        </span>` : ''}
                    </div>
                    <h2 class="text-base sm:text-lg font-semibold text-slate-900 dark:text-white leading-relaxed mb-6">${escHtml(q.q)}</h2>

                    <div class="space-y-3">
                        ${q.options.map((opt, idx) => {
                            let btnClass = "border-slate-200 dark:border-slate-700 hover:border-brand-400 hover:bg-slate-50 dark:hover:bg-slate-700/50 text-slate-700 dark:text-slate-200";
                            if (!isExam && isAnswered) {
                                if (idx === q.ans) {
                                    btnClass = "border-emerald-500 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-200 font-medium";
                                } else if (idx === userAns && idx !== q.ans) {
                                    btnClass = "border-rose-500 bg-rose-50 dark:bg-rose-900/30 text-rose-800 dark:text-rose-200";
                                } else {
                                    btnClass = "border-slate-200 dark:border-slate-700 opacity-60";
                                }
                            } else if (isExam && userAns === idx) {
                                btnClass = "border-brand-500 bg-brand-50 dark:bg-brand-900/30 text-brand-800 dark:text-brand-200 font-medium";
                            }
                            return `
                            <button onclick="app.selectAnswer(${q.id}, ${idx})" class="w-full text-left p-3.5 sm:p-4 rounded-xl border-2 transition flex items-start gap-3 ${btnClass}">
                                <span class="w-6 h-6 shrink-0 rounded-md bg-white dark:bg-slate-900 border border-current/20 flex items-center justify-center text-xs font-bold">${letters[idx]}</span>
                                <span class="text-sm sm:text-base leading-snug">${escHtml(opt)}</span>
                            </button>`;
                        }).join('')}
                    </div>

                    <!-- Khung Giải thích & Mẹo nhớ nhanh -->
                    ${!isExam && isAnswered ? `
                    <div class="mt-5 space-y-3 fade-in">
                        ${isCorrect ? `
                        <div class="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800">
                            <p class="font-bold text-sm text-emerald-700 dark:text-emerald-400">✓ Chính xác!</p>
                            ${q.exp ? `<p class="text-sm text-slate-700 dark:text-slate-300 mt-1.5 leading-relaxed"><span class="font-semibold text-emerald-700 dark:text-emerald-400">💡 Ghi nhớ:</span> ${escHtml(q.exp)}</p>` : ''}
                        </div>` : `
                        <div class="rounded-2xl overflow-hidden border border-rose-200 dark:border-rose-800/80 shadow-sm">
                            <div class="px-4 py-3 bg-rose-50 dark:bg-rose-950/40 flex items-center justify-between gap-2">
                                <p class="font-bold text-sm text-rose-700 dark:text-rose-400">✗ Chưa đúng! Đáp án đúng là ${letters[q.ans]}.</p>
                                <button onclick="app.toggleBookmark(${q.id})" class="shrink-0 px-2.5 py-1 rounded-lg text-xs font-semibold transition ${isBookmarked ? 'bg-amber-500 text-white' : 'bg-white dark:bg-slate-800 text-amber-600 dark:text-amber-400 border border-amber-300 dark:border-amber-700'}">
                                    ${isBookmarked ? '★ Đã đánh dấu' : '☆ Lưu câu khó'}
                                </button>
                            </div>
                            <div class="p-4 bg-amber-50/90 dark:bg-amber-950/30 border-t border-amber-200/80 dark:border-amber-800/50 space-y-2.5">
                                <div class="flex items-start gap-2.5">
                                    <span class="text-base leading-none mt-0.5">💡</span>
                                    <div class="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                                        <span class="font-bold text-amber-800 dark:text-amber-300">Mẹo nhớ nhanh: </span>
                                        ${escHtml(q.exp || ('Ghi nhớ đáp án đúng là ' + letters[q.ans] + ': ' + q.options[q.ans]))}
                                    </div>
                                </div>
                                ${chapterTips.length > 0 ? `
                                <div class="pt-1">
                                    <button onclick="app.toggleChapterTips()" class="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:underline">
                                        <span>📘 ${this.state.showChapterTips ? 'Ẩn' : 'Xem'} bảng tóm tắt Mẹo nhớ Chương ${topic.id}</span>
                                        <svg class="w-3.5 h-3.5 transition-transform ${this.state.showChapterTips ? 'rotate-180' : ''}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
                                    </button>
                                    ${this.state.showChapterTips ? `
                                    <ul class="mt-2.5 space-y-1.5 text-xs text-slate-700 dark:text-slate-300 bg-white/80 dark:bg-slate-900/50 rounded-xl p-3 border border-amber-200/70 dark:border-amber-800/40">
                                        ${chapterTips.map(t => `<li class="flex items-start gap-1.5"><span class="text-amber-500 font-bold">•</span><span class="leading-relaxed">${escHtml(t)}</span></li>`).join('')}
                                    </ul>` : ''}
                                </div>` : ''}
                            </div>
                        </div>`}
                    </div>` : ''}
                </div>

                <!-- Nút điều hướng -->
                <div class="flex items-center justify-between gap-3 pt-1">
                    <button onclick="app.prevQuestion()" ${this.state.currentIndex === 0 ? 'disabled' : ''} class="px-5 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-700 transition">
                        Câu trước
                    </button>
                    ${isExam ? `
                    <button onclick="app.finishQuiz()" class="px-4 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold transition">
                        Nộp bài
                    </button>` : ''}
                    <button onclick="app.nextQuestion()" class="px-6 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold transition shadow-sm">
                        ${this.state.currentIndex === total - 1 ? 'Xem kết quả' : 'Câu tiếp theo'}
                    </button>
                </div>
            </div>`;
        },

        viewResult() {
            let correct = 0;
            const wrongList = [];
            this.state.quizList.forEach(q => {
                const ua = this.state.userAnswers[q.id];
                if (ua === q.ans) correct++;
                else wrongList.push({ q, ua });
            });
            const total = this.state.quizList.length;
            const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
            const letters = ['A', 'B', 'C', 'D'];

            return `
            <div class="max-w-2xl mx-auto space-y-6 fade-in">
                <div class="bg-white dark:bg-slate-800 p-7 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm text-center">
                    <div class="w-20 h-20 mx-auto rounded-full flex items-center justify-center text-3xl font-bold ${percent >= 70 ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-400' : 'bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-400'}">
                        ${percent}%
                    </div>
                    <h2 class="text-2xl font-bold text-slate-900 dark:text-white mt-4">Hoàn thành bài ôn tập!</h2>
                    <p class="text-slate-500 dark:text-slate-400 mt-2">Bạn trả lời đúng <strong class="text-slate-900 dark:text-white">${correct}/${total}</strong> câu hỏi.</p>
                    <div class="flex flex-wrap justify-center gap-3 mt-6">
                        <button onclick="app.navigate('dashboard')" class="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm transition">
                            Về trang chủ
                        </button>
                        <button onclick="app.startReviewWrong()" class="px-5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 hover:bg-rose-100 font-semibold text-sm transition">
                            Ôn lại câu làm sai
                        </button>
                    </div>
                </div>

                ${wrongList.length > 0 ? `
                <div class="space-y-3">
                    <h3 class="font-bold text-sm text-slate-700 dark:text-slate-300 px-1">Xem nhanh ${wrongList.length} câu sai / chưa làm kèm Mẹo nhớ:</h3>
                    ${wrongList.map(({ q, ua }) => {
                        const isBm = this.state.progress.bookmarkIds.includes(q.id);
                        return `
                    <div class="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-rose-200/70 dark:border-rose-900/40 shadow-sm text-left space-y-2">
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-[11px] text-slate-400">Chương ${q.topicId} • Câu #${q.id}</span>
                            <button onclick="app.toggleBookmark(${q.id})" class="text-xs font-semibold px-2 py-0.5 rounded-lg ${isBm ? 'bg-amber-500 text-white' : 'bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400'}">
                                ${isBm ? '★ Đã lưu' : '☆ Lưu câu khó'}
                            </button>
                        </div>
                        <p class="font-semibold text-sm text-slate-900 dark:text-white">${escHtml(q.q)}</p>
                        ${ua !== undefined ? `<p class="text-xs text-rose-600 dark:text-rose-400">✗ Bạn chọn: ${letters[ua]}. ${escHtml(q.options[ua])}</p>` : `<p class="text-xs text-slate-400">• Chưa trả lời</p>`}
                        <p class="text-sm text-emerald-600 dark:text-emerald-400 font-medium">✓ Đáp án: ${letters[q.ans]}. ${escHtml(q.options[q.ans])}</p>
                        ${q.exp ? `<div class="p-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/40 text-xs text-slate-700 dark:text-slate-200 leading-relaxed"><strong class="text-amber-800 dark:text-amber-300">💡 Mẹo nhớ:</strong> ${escHtml(q.exp)}</div>` : ''}
                    </div>`;
                    }).join('')}
                </div>` : ''}
            </div>`;
        },

        viewSearch() {
            return `
            <div class="max-w-3xl mx-auto space-y-4 fade-in">
                <div class="flex items-center gap-2">
                    <button onclick="app.navigate('dashboard')" class="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"></path></svg>
                    </button>
                    <input id="searchInput" oninput="app.handleSearch(this.value)" type="text" placeholder="Nhập từ khóa cần tra cứu..." class="flex-1 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500 text-base">
                </div>
                <div id="searchResults" class="space-y-3">
                    ${this.renderSearchItems(QUESTIONS.slice(0, 60), QUESTIONS.length)}
                </div>
            </div>`;
        },

        handleSearch(keyword) {
            const k = keyword.trim().toLowerCase();
            const filtered = k ? QUESTIONS.filter(q =>
                q.q.toLowerCase().includes(k) ||
                q.options.some(o => o.toLowerCase().includes(k)) ||
                (q.exp && q.exp.toLowerCase().includes(k)) ||
                String(q.id) === k
            ) : QUESTIONS;
            document.getElementById('searchResults').innerHTML = this.renderSearchItems(filtered.slice(0, 100), filtered.length);
        },

        renderSearchItems(list, totalMatched) {
            if (list.length === 0) {
                return `<p class="text-center text-slate-500 py-8 text-sm">Không tìm thấy câu hỏi nào phù hợp.</p>`;
            }
            const letters = ['A', 'B', 'C', 'D'];
            const note = totalMatched > list.length
                ? `<p class="text-xs text-slate-400 px-1">Đang hiển thị ${list.length}/${totalMatched} câu — nhập thêm từ khóa để lọc nhanh hơn.</p>`
                : `<p class="text-xs text-slate-400 px-1">Tìm thấy ${totalMatched} câu hỏi.</p>`;
            return note + list.map(q => `
                <div class="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
                    <div class="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
                        <span>Chương ${q.topicId} • Câu #${q.id}</span>
                        ${CFG.hasTags && q.tag ? `<span class="px-2 py-0.5 rounded-full ${q.tag === 'tc' ? 'bg-brand-50 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300 font-semibold' : 'bg-slate-100 dark:bg-slate-700 text-slate-500'}">${q.tag === 'tc' ? 'Tiêu chuẩn' : 'Bổ sung'}</span>` : ''}
                    </div>
                    <p class="font-semibold text-sm text-slate-900 dark:text-white">${escHtml(q.q)}</p>
                    <p class="text-sm text-emerald-600 dark:text-emerald-400 font-medium mt-2">✓ Đáp án ${letters[q.ans]}: ${escHtml(q.options[q.ans])}</p>
                    ${q.exp ? `<p class="text-xs text-amber-800 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/30 rounded-lg px-2.5 py-1.5 mt-2">💡 ${escHtml(q.exp)}</p>` : ''}
                </div>
            `).join('');
        }
    };

    window.app = app;
    window.addEventListener('DOMContentLoaded', function () {
        app.init();
    });
})();
