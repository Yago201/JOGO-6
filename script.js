        /**
         * ==========================================
         * 1. CONFIGURAÇÃO INICIAL E CANVAS RESPONSIVO
         * ==========================================
         */
        const canvas = document.getElementById('gameCanvas');
        const ctx = canvas.getContext('2d');
        const wrapper = document.getElementById('game-wrapper');

        const LOGICAL_HEIGHT = 432;
        let logicalWidth = 768;

        function resizeCanvas() {
            const rect = wrapper.getBoundingClientRect();
            const aspect = rect.width / rect.height;
            logicalWidth = Math.round(LOGICAL_HEIGHT * aspect);
            canvas.width = logicalWidth;
            canvas.height = LOGICAL_HEIGHT;
            ctx.imageSmoothingEnabled = false;
        }
        window.addEventListener('resize', resizeCanvas);
        resizeCanvas();

        /**
         * ==========================================
         * 2. SINTETIZADOR DE ÁUDIO RETRÔ (WEB AUDIO API)
         * ==========================================
         */
        class RetroSound {
            constructor() {
                this.ctx = null;
                this.muted = false;
            }

            init() {
                if (!this.ctx) {
                    const AudioCtx = window.AudioContext || window.webkitAudioContext;
                    this.ctx = new AudioCtx();
                }
                if (this.ctx.state === 'suspended') {
                    this.ctx.resume();
                }
            }

            playTone(freqStart, freqEnd, duration, type = 'square', volume = 0.12, delay = 0) {
                if (this.muted) return;
                this.init();
                const now = this.ctx.currentTime + delay;
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();

                osc.type = type;
                osc.frequency.setValueAtTime(freqStart, now);
                if (freqEnd !== freqStart) {
                    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), now + duration);
                }

                gain.gain.setValueAtTime(volume, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

                osc.connect(gain);
                gain.connect(this.ctx.destination);

                osc.start(now);
                osc.stop(now + duration);
            }

            jump(isSuper) {
                this.playTone(isSuper ? 180 : 240, isSuper ? 520 : 640, 0.18, 'square', 0.1);
            }

            coin() {
                this.playTone(987.77, 987.77, 0.08, 'square', 0.12, 0);
                this.playTone(1318.51, 1318.51, 0.25, 'square', 0.12, 0.08);
            }

            stomp() {
                this.playTone(320, 90, 0.12, 'sawtooth', 0.14);
            }

            bump() {
                this.playTone(140, 70, 0.09, 'triangle', 0.16);
            }

            breakBlock() {
                this.playTone(180, 55, 0.14, 'sawtooth', 0.18);
                this.playTone(120, 40, 0.12, 'square', 0.15, 0.03);
            }

            powerupAppear() {
                const notes = [330, 392, 659, 523, 587, 784];
                notes.forEach((n, i) => this.playTone(n, n, 0.07, 'triangle', 0.12, i * 0.06));
            }

            powerupCollect() {
                const notes = [330, 392, 659, 523, 587, 784, 1046];
                notes.forEach((n, i) => this.playTone(n, n, 0.08, 'square', 0.12, i * 0.055));
            }

            shrink() {
                const notes = [520, 440, 350, 260];
                notes.forEach((n, i) => this.playTone(n, n, 0.08, 'sawtooth', 0.12, i * 0.06));
            }

            die() {
                const notes = [493, 698, 698, 698, 659, 587, 523];
                notes.forEach((n, i) => this.playTone(n, n, 0.13, 'square', 0.13, i * 0.12));
            }

            win() {
                const notes = [261, 329, 392, 523, 659, 784, 1046, 784, 1046];
                notes.forEach((n, i) => this.playTone(n, n, 0.12, 'square', 0.13, i * 0.11));
            }
        }

        const sound = new RetroSound();

        /**
         * ==========================================
         * 3. DEFINIÇÃO DOS 6 PERSONAGENS JOGÁVEIS
         * ==========================================
         */
        const DEFAULT_CHAR_STYLES = {
            mario: { name: 'YAGO', shirtColor: '#18181b', pantsColor: '#1e293b', skinColor: '#d9a47e', glasses: false },
            vini_monkey: { name: 'VINI MONKEY', shirtColor: '#18181b', pantsColor: '#0f172a', skinColor: '#d6a27e', glasses: false },
            paulo: { name: 'PAULO', shirtColor: '#f8fafc', pantsColor: '#c2a878', skinColor: '#c68e6b', glasses: false },
            gustavo: { name: 'GUSTAVO', shirtColor: '#d6cbb8', pantsColor: '#1e293b', skinColor: '#d6a27e', glasses: false },
            alejandro: { name: 'ALEJANDRO GAY', shirtColor: '#1e2226', pantsColor: '#0f172a', skinColor: '#dcb090', glasses: false },
            friend: { name: 'NALBERTH', shirtColor: '#18181b', pantsColor: '#1e293b', skinColor: '#d9a47e', glasses: true }
        };

        const CHARACTERS = [
            { id: 'mario', ...DEFAULT_CHAR_STYLES.mario },
            { id: 'vini_monkey', ...DEFAULT_CHAR_STYLES.vini_monkey },
            { id: 'paulo', ...DEFAULT_CHAR_STYLES.paulo },
            { id: 'gustavo', ...DEFAULT_CHAR_STYLES.gustavo },
            { id: 'alejandro', ...DEFAULT_CHAR_STYLES.alejandro },
            { id: 'friend', ...DEFAULT_CHAR_STYLES.friend }
        ];

        let selectedCharIndexP1 = 0;
        let editingCharIndex = 0;
        let tempEditConfig = { ...CHARACTERS[0] };

        /**
         * ==========================================
         * 4. DESENHO DOS SPRITES DOS PERSONAGENS
         * ==========================================
         */
        function drawCharacterSprite(c, charId, w, h, animFrame, onGround, customOverride = null) {
            const cfg = customOverride || CHARACTERS.find(ch => ch.id === charId) || DEFAULT_CHAR_STYLES[charId];
            const p = (rx, ry, rw, rh, color) => {
                c.fillStyle = color;
                c.fillRect(Math.round(rx), Math.round(ry), Math.round(rw), Math.round(rh));
            };

            const drawGlasses = (gx, gy, gw) => {
                if (!cfg.glasses) return;
                p(gx, gy, gw, 1, '#94a3b8');
                p(gx + 1, gy, gw - 2, 4, 'rgba(224, 242, 254, 0.35)');
            };

            if (charId === 'mario') {
                // Yago (baseado na foto: cabelo curto preto com degradê lateral, camisa preta de time com detalhe branco no peito e detalhe vermelho/azul na manga)
                const headY = 3;
                const bodyTop = 18;
                const bodyH = h - 25;

                // Cabelo preto curto texturizado no topo + degradê lateral
                p(5, 0, w - 9, 5, '#18181b');
                p(4, 3, 4, 5, '#27272a');
                // Orelha
                p(4, headY + 5, 3, 4, cfg.skinColor);
                // Rosto
                p(5, headY + 2, w - 9, 13, cfg.skinColor);

                // Sobrancelha e olho escuro
                p(w - 11, headY + 4, 4, 1, '#18181b');
                p(w - 10, headY + 6, 3, 3, '#111');
                p(w - 9, headY + 6, 1, 1, '#fff');
                drawGlasses(w - 13, headY + 5, 8);

                // Sombra sutil de bigode e boca
                p(w - 11, headY + 10, 5, 1, 'rgba(24, 24, 27, 0.38)');
                p(w - 10, headY + 12, 4, 1, '#b87668');

                // Camisa preta com gola em V e detalhe branco no peito
                const shirtH = Math.floor(bodyH * 0.62);
                p(4, bodyTop, w - 8, shirtH, cfg.shirtColor);
                p(w - 11, bodyTop, 4, 3, cfg.skinColor);
                p(w - 10, bodyTop + 5, 4, 2, '#f8fafc');

                // Braço com manga preta e detalhe colorido (azul/vermelho) na barra
                const armOffset = !onGround ? -3 : (animFrame === 1 ? 2 : 0);
                p(9, bodyTop + 1 + armOffset, 6, 4, cfg.shirtColor);
                p(9, bodyTop + 5 + armOffset, 3, 2, '#ef4444');
                p(12, bodyTop + 5 + armOffset, 3, 2, '#38bdf8');
                p(10, bodyTop + 7 + armOffset, 4, Math.floor(bodyH * 0.42), cfg.skinColor);

                // Calça escura
                const pantsTop = bodyTop + shirtH;
                const pantsH = h - pantsTop - 5;
                p(5, pantsTop, w - 10, pantsH, cfg.pantsColor);

                // Tênis escuros com detalhe branco
                if (!onGround) {
                    p(4, h - 5, 8, 5, '#111');
                    p(w - 11, h - 7, 8, 5, '#111');
                } else if (animFrame === 1) {
                    p(3, h - 5, 8, 5, '#111');
                    p(w - 11, h - 5, 8, 5, '#111');
                } else {
                    p(6, h - 5, 7, 5, '#111');
                    p(w - 13, h - 5, 7, 5, '#111');
                }
            } else if (charId === 'vini_monkey') {
                // Vini Monkey
                const headY = 3;
                const bodyTop = 18;
                const bodyH = h - 25;

                p(5, 0, w - 9, 5, '#18181b');
                p(4, 3, 4, 5, '#27272a');
                p(4, headY + 5, 3, 4, cfg.skinColor);
                p(5, headY + 2, w - 9, 13, cfg.skinColor);

                p(w - 11, headY + 4, 4, 1, '#18181b');
                p(w - 10, headY + 6, 3, 3, '#111');
                p(w - 9, headY + 6, 1, 1, '#fff');
                drawGlasses(w - 13, headY + 5, 8);

                p(w - 11, headY + 10, 6, 1, '#27272a');
                p(w - 10, headY + 12, 4, 1, '#a86454');

                const shirtH = Math.floor(bodyH * 0.62);
                p(4, bodyTop, w - 8, shirtH, cfg.shirtColor);
                p(w - 12, bodyTop, 6, 3, '#f97316');
                p(5, bodyTop + 1, w - 10, 2, '#f97316');

                const armOffset = !onGround ? -3 : (animFrame === 1 ? 2 : 0);
                p(9, bodyTop + 1 + armOffset, 6, 5, cfg.shirtColor);
                p(9, bodyTop + 5 + armOffset, 6, 1, '#f97316');
                p(10, bodyTop + 6 + armOffset, 4, Math.floor(bodyH * 0.45), cfg.skinColor);

                const pantsTop = bodyTop + shirtH;
                const pantsH = h - pantsTop - 5;
                p(5, pantsTop, w - 10, pantsH, cfg.pantsColor);

                if (!onGround) {
                    p(4, h - 5, 8, 5, '#f97316');
                    p(w - 11, h - 7, 8, 5, '#f97316');
                } else if (animFrame === 1) {
                    p(3, h - 5, 8, 5, '#f97316');
                    p(w - 11, h - 5, 8, 5, '#f97316');
                } else {
                    p(6, h - 5, 7, 5, '#f97316');
                    p(w - 13, h - 5, 7, 5, '#f97316');
                }
            } else if (charId === 'paulo') {
                // Paulo
                const headY = 2;
                const bodyTop = 17;
                const bodyH = h - 23;

                p(5, 0, w - 10, 4, '#18181b');
                p(4, 3, 3, 4, '#27272a');
                p(4, headY + 5, 3, 4, cfg.skinColor);
                p(5, headY + 2, w - 10, 12, cfg.skinColor);

                p(w - 10, headY + 5, 3, 3, '#111');
                p(w - 9, headY + 5, 1, 1, '#fff');
                drawGlasses(w - 13, headY + 4, 8);
                p(w - 11, headY + 9, 5, 2, '#ffffff');

                const shirtH = Math.floor(bodyH * 0.56);
                p(4, bodyTop, w - 8, shirtH, cfg.shirtColor);
                p(w - 9, bodyTop + 4, 2, 1, '#ef4444');

                const armOffset = !onGround ? -3 : (animFrame === 1 ? 2 : 0);
                p(9, bodyTop + 1 + armOffset, 5, 5, cfg.shirtColor);
                p(10, bodyTop + 6 + armOffset, 4, Math.floor(bodyH * 0.45), cfg.skinColor);

                const pantsTop = bodyTop + shirtH;
                const pantsH = h - pantsTop - 5;
                p(5, pantsTop, w - 10, pantsH, cfg.pantsColor);
                p(7, pantsTop + 4, 4, 4, 'rgba(0,0,0,0.15)');

                if (!onGround) {
                    p(4, h - 5, 8, 5, '#f1f5f9');
                    p(w - 11, h - 7, 8, 5, '#f1f5f9');
                } else if (animFrame === 1) {
                    p(3, h - 5, 8, 5, '#f1f5f9');
                    p(w - 11, h - 5, 8, 5, '#f1f5f9');
                } else {
                    p(6, h - 5, 7, 5, '#f1f5f9');
                    p(w - 13, h - 5, 7, 5, '#f1f5f9');
                }
            } else if (charId === 'gustavo') {
                // Gustavo
                const headY = 3;
                const bodyTop = 18;
                const bodyH = h - 25;

                p(4, 0, w - 8, 6, '#18181b');
                p(3, 4, 4, 6, '#27272a');
                p(4, headY + 6, 3, 4, cfg.skinColor);
                p(5, headY + 2, w - 9, 13, cfg.skinColor);

                p(w - 11, headY + 4, 5, 2, '#18181b');
                p(w - 10, headY + 6, 3, 3, '#111');
                p(w - 9, headY + 6, 1, 1, '#fff');
                drawGlasses(w - 13, headY + 5, 8);

                p(w - 11, headY + 10, 6, 1, '#18181b');
                p(w - 10, headY + 11, 4, 1, '#b87668');
                p(w - 9, headY + 12, 2, 1, '#18181b');
                p(w - 10, headY + 13, 5, 2, '#18181b');

                const shirtH = Math.floor(bodyH * 0.62);
                p(4, bodyTop, w - 8, shirtH, cfg.shirtColor);
                p(w - 12, bodyTop, 5, 2, 'rgba(0,0,0,0.15)');

                const armOffset = !onGround ? -3 : (animFrame === 1 ? 2 : 0);
                p(9, bodyTop + 1 + armOffset, 6, 5, cfg.shirtColor);
                p(10, bodyTop + 6 + armOffset, 4, Math.floor(bodyH * 0.45), cfg.skinColor);

                const pantsTop = bodyTop + shirtH;
                const pantsH = h - pantsTop - 5;
                p(5, pantsTop, w - 10, pantsH, cfg.pantsColor);

                if (!onGround) {
                    p(4, h - 5, 8, 5, '#111');
                    p(w - 11, h - 7, 8, 5, '#111');
                } else if (animFrame === 1) {
                    p(3, h - 5, 8, 5, '#111');
                    p(w - 11, h - 5, 8, 5, '#111');
                } else {
                    p(6, h - 5, 7, 5, '#111');
                    p(w - 13, h - 5, 7, 5, '#111');
                }
            } else if (charId === 'alejandro') {
                // Alejandro Gay (com caneca na mão)
                const headY = 3;
                const bodyTop = 18;
                const bodyH = h - 25;

                p(3, 0, w - 6, 6, '#18181b');
                p(2, 4, 4, 6, '#27272a');
                p(3, headY + 6, 3, 4, cfg.skinColor);
                p(4, headY + 2, w - 7, 13, cfg.skinColor);

                p(w - 11, headY + 4, 5, 2, '#18181b');
                p(w - 10, headY + 6, 3, 3, '#111');
                p(w - 9, headY + 6, 1, 1, '#fff');
                drawGlasses(w - 13, headY + 5, 8);

                p(w - 12, headY + 10, 7, 1, '#18181b');
                p(6, headY + 10, 3, 4, '#18181b');
                p(w - 12, headY + 12, 7, 3, '#18181b');

                const shirtH = Math.floor(bodyH * 0.64);
                p(2, bodyTop, w - 4, shirtH, cfg.shirtColor);
                p(w - 10, bodyTop, 4, 4, cfg.skinColor);

                const armOffset = !onGround ? -2 : (animFrame === 1 ? 1 : 0);
                p(8, bodyTop + 1 + armOffset, 6, 5, cfg.shirtColor);
                p(9, bodyTop + 6 + armOffset, 8, 4, cfg.skinColor);

                const mugX = w - 7;
                const mugY = bodyTop + 2 + armOffset;
                p(mugX, mugY, 6, 8, '#f59e0b');
                p(mugX, mugY - 2, 6, 2, '#ffffff');
                p(mugX - 2, mugY + 2, 2, 4, '#cbd5e1');

                const pantsTop = bodyTop + shirtH;
                const pantsH = h - pantsTop - 5;
                p(4, pantsTop, w - 8, pantsH, cfg.pantsColor);

                if (!onGround) {
                    p(3, h - 5, 8, 5, '#111');
                    p(w - 10, h - 7, 8, 5, '#111');
                } else if (animFrame === 1) {
                    p(2, h - 5, 8, 5, '#111');
                    p(w - 10, h - 5, 8, 5, '#111');
                } else {
                    p(5, h - 5, 7, 5, '#111');
                    p(w - 12, h - 5, 7, 5, '#111');
                }
            } else if (charId === 'friend') {
                // Nalberth
                const headY = 3;
                const bodyTop = 18;
                const bodyH = h - 25;

                p(3, 0, w - 7, 5, '#18181b');
                p(2, 4, 4, 11, '#18181b');
                p(5, headY + 2, w - 9, 13, cfg.skinColor);

                p(w - 11, headY + 4, 4, 1, '#18181b');
                p(w - 10, headY + 6, 3, 3, '#111');
                p(w - 9, headY + 6, 1, 1, '#fff');
                drawGlasses(w - 13, headY + 5, 8);

                p(w - 11, headY + 10, 6, 1, '#18181b');
                p(w - 10, headY + 12, 4, 1, '#b87668');
                p(w - 10, headY + 13, 5, 2, '#18181b');

                const shirtH = Math.floor(bodyH * 0.62);
                p(1, bodyTop + 1, 4, shirtH + 1, '#27272a');
                p(2, bodyTop + 4, 2, 2, '#e2e8f0');

                p(4, bodyTop, w - 8, shirtH, cfg.shirtColor);
                p(7, bodyTop, 3, shirtH, '#3f3f46');

                const armOffset = !onGround ? -3 : (animFrame === 1 ? 2 : 0);
                p(9, bodyTop + 1 + armOffset, 5, Math.floor(bodyH * 0.52), cfg.shirtColor);
                p(9, bodyTop + 1 + Math.floor(bodyH * 0.52) + armOffset, 5, 3, cfg.skinColor);

                const pantsTop = bodyTop + shirtH;
                const pantsH = h - pantsTop - 5;
                p(5, pantsTop, w - 10, pantsH, cfg.pantsColor);

                if (!onGround) {
                    p(4, h - 5, 8, 5, '#111');
                    p(w - 11, h - 7, 8, 5, '#111');
                } else if (animFrame === 1) {
                    p(3, h - 5, 8, 5, '#111');
                    p(w - 11, h - 5, 8, 5, '#111');
                } else {
                    p(6, h - 5, 7, 5, '#111');
                    p(w - 13, h - 5, 7, 5, '#111');
                }
            }
        }

        /**
         * ==========================================
         * 5. ESTADO DO JOGO E CONSTANTES DE FÍSICA
         * ==========================================
         */
        const TILE_SIZE = 32;
        const LEVEL_ROWS = 14;
        const LEVEL_COLS = 150;
        const GRAVITY = 1500;
        const MAX_FALL_SPEED = 780;

        let gameState = 'START';
        let score = 0;
        let coins = 0;
        let timeLeft = 400;
        let timeAccumulator = 0;
        let cameraX = 0;

        const keys = {};

        /**
         * ==========================================
         * 6. CONSTRUÇÃO DO MAPA (MUNDO 1-1)
         * ==========================================
         */
        let grid = [];
        let bumpedBlocks = [];
        let enemies = [];
        let items = [];
        let floatingCoins = [];
        let particles = [];
        let clouds = [];
        let hills = [];
        let bushes = [];

        const flagPole = {
            x: 138 * TILE_SIZE + 14,
            y: 3 * TILE_SIZE,
            height: 9 * TILE_SIZE,
            flagY: 3 * TILE_SIZE + 8,
            reached: false
        };

        const castlePos = {
            x: 142 * TILE_SIZE,
            y: 7 * TILE_SIZE
        };

        function buildLevel() {
            grid = Array.from({ length: LEVEL_ROWS }, () => Array(LEVEL_COLS).fill(null));
            bumpedBlocks = [];
            enemies = [];
            items = [];
            floatingCoins = [];
            particles = [];

            flagPole.flagY = 3 * TILE_SIZE + 8;
            flagPole.reached = false;

            const pits = new Set([
                28, 29,
                52, 53, 54,
                84, 85,
                108, 109, 110
            ]);

            for (let c = 0; c < LEVEL_COLS; c++) {
                if (!pits.has(c)) {
                    grid[12][c] = { type: 'ground' };
                    grid[13][c] = { type: 'ground' };
                }
            }

            const setBlock = (row, col, type, content = null) => {
                if (row >= 0 && row < LEVEL_ROWS && col >= 0 && col < LEVEL_COLS) {
                    grid[row][col] = { type, content, bumpOffset: 0 };
                }
            };

            const addPipe = (col, height) => {
                const topRow = 12 - height;
                for (let r = topRow; r < 12; r++) {
                    const isTop = r === topRow;
                    grid[r][col] = { type: isTop ? 'pipe_top_l' : 'pipe_body_l' };
                    grid[r][col + 1] = { type: isTop ? 'pipe_top_r' : 'pipe_body_r' };
                }
            };

            setBlock(8, 14, 'question', 'coin');
            setBlock(8, 18, 'brick');
            setBlock(8, 19, 'question', 'mushroom');
            setBlock(8, 20, 'brick');
            setBlock(8, 21, 'question', 'coin');
            setBlock(8, 22, 'brick');
            setBlock(4, 20, 'question', 'coin');

            addPipe(25, 2);
            addPipe(34, 3);
            addPipe(42, 4);
            addPipe(48, 3);

            setBlock(8, 58, 'brick');
            setBlock(8, 59, 'question', 'mushroom');
            setBlock(8, 60, 'brick');

            for (let c = 62; c <= 68; c++) {
                setBlock(4, c, 'brick');
            }
            setBlock(4, 65, 'question', 'coin');

            setBlock(8, 74, 'question', 'coin');
            setBlock(8, 77, 'question', 'coin');
            setBlock(8, 80, 'question', 'coin');
            setBlock(4, 77, 'question', 'mushroom');

            for (let step = 0; step < 4; step++) {
                for (let h = 0; h <= step; h++) {
                    setBlock(11 - h, 90 + step, 'hard');
                }
            }
            for (let step = 0; step < 4; step++) {
                for (let h = 0; h < 4 - step; h++) {
                    setBlock(11 - h, 96 + step, 'hard');
                }
            }

            addPipe(104, 2);
            setBlock(8, 114, 'brick');
            setBlock(8, 115, 'brick');
            setBlock(8, 116, 'question', 'coin');
            setBlock(8, 117, 'brick');

            for (let step = 0; step < 7; step++) {
                for (let h = 0; h <= step; h++) {
                    setBlock(11 - h, 124 + step, 'hard');
                }
            }
            setBlock(11, 138, 'hard');

            const enemySpawns = [
                { col: 19, type: 'goomba' },
                { col: 31, type: 'goomba' },
                { col: 39, type: 'koopa' },
                { col: 45, type: 'goomba' },
                { col: 46.5, type: 'goomba' },
                { col: 64, type: 'goomba' },
                { col: 66, type: 'koopa' },
                { col: 76, type: 'goomba' },
                { col: 79, type: 'goomba' },
                { col: 101, type: 'koopa' },
                { col: 115, type: 'goomba' },
                { col: 118, type: 'goomba' }
            ];

            enemySpawns.forEach(sp => {
                const enemy = new Enemy(sp.col * TILE_SIZE, 0, sp.type);
                enemy.y = 12 * TILE_SIZE - enemy.h;
                enemies.push(enemy);
            });

            clouds = [];
            hills = [];
            bushes = [];
            for (let i = 0; i < 30; i++) {
                clouds.push({
                    x: i * 240 + (i % 3) * 40,
                    y: 40 + (i % 3) * 28,
                    size: (i % 2) + 1
                });
                if (i % 2 === 0) {
                    hills.push({
                        x: i * 260 + 30,
                        width: 110 + (i % 2) * 50,
                        height: 55 + (i % 2) * 35
                    });
                }
                bushes.push({
                    x: i * 230 + 120,
                    segments: (i % 3) + 1
                });
            }
        }

        /**
         * ==========================================
         * 7. CLASSES DO JOGADOR, INIMIGOS E ITENS
         * ==========================================
         */
        class Player {
            constructor(x, y) {
                this.startX = x;
                this.startY = y;
                this.reset();
            }

            getCharId() {
                return CHARACTERS[selectedCharIndexP1].id;
            }

            getBaseDimensions(isSuper) {
                const charId = this.getCharId();
                if (charId === 'paulo') {
                    return isSuper ? { w: 28, h: 60 } : { w: 27, h: 42 };
                }
                if (charId === 'alejandro' || charId === 'gustavo') {
                    return isSuper ? { w: 30, h: 56 } : { w: 29, h: 37 };
                }
                return isSuper ? { w: 28, h: 56 } : { w: 28, h: 36 };
            }

            reset() {
                this.isSuper = false;
                const dims = this.getBaseDimensions(false);
                this.w = dims.w;
                this.h = dims.h;
                this.x = this.startX;
                this.y = this.startY - (this.h - 36);
                this.vx = 0;
                this.vy = 0;
                this.facing = 1;
                this.onGround = false;
                this.invulnerableTimer = 0;
                this.animTimer = 0;
                this.animFrame = 0;
                this.dead = false;
                this.deathTimer = 0;
                this.winWalk = false;
            }

            grow() {
                if (!this.isSuper) {
                    const oldH = this.h;
                    this.isSuper = true;
                    const dims = this.getBaseDimensions(true);
                    this.w = dims.w;
                    this.h = dims.h;
                    this.y -= (this.h - oldH);
                    spawnParticles(this.x + this.w / 2, this.y + this.h / 2, '#facc15', 14);
                }
                score += 1000;
                sound.powerupCollect();
            }

            takeDamage() {
                if (this.invulnerableTimer > 0 || this.dead) return;
                if (this.isSuper) {
                    const oldH = this.h;
                    this.isSuper = false;
                    const dims = this.getBaseDimensions(false);
                    this.w = dims.w;
                    this.h = dims.h;
                    this.y += (oldH - this.h);
                    this.invulnerableTimer = 1.8;
                    sound.shrink();
                    spawnParticles(this.x + this.w / 2, this.y + this.h / 2, '#ffffff', 10);
                } else {
                    this.die();
                }
            }

            die() {
                if (this.dead) return;
                this.dead = true;
                this.deathTimer = 0;
                this.vy = -480;
                this.vx = 0;
                sound.die();
            }

            update(dt) {
                if (this.dead) {
                    this.deathTimer += dt;
                    this.vy += GRAVITY * dt;
                    this.y += this.vy * dt;
                    if (this.deathTimer > 2.2) {
                        gameState = 'GAMEOVER';
                        document.getElementById('gameover-score').textContent = 'PONTUAÇÃO: ' + String(score).padStart(6, '0');
                        document.getElementById('gameover-screen').classList.remove('hidden');
                    }
                    return;
                }

                if (this.invulnerableTimer > 0) {
                    this.invulnerableTimer -= dt;
                }

                if (this.winWalk) {
                    this.vx = 130;
                    this.facing = 1;
                    this.vy += GRAVITY * dt;
                    this.moveHorizontal(dt);
                    this.moveVertical(dt);
                    this.updateAnimation(dt);

                    if (this.x >= castlePos.x + 48) {
                        gameState = 'VICTORY';
                        const charName = CHARACTERS[selectedCharIndexP1].name;
                        document.getElementById('victory-char-msg').textContent = `${charName} CHEGOU AO CASTELO!`;
                        document.getElementById('victory-score').textContent = 'PONTUAÇÃO FINAL: ' + String(score).padStart(6, '0');
                        document.getElementById('victory-screen').classList.remove('hidden');
                    }
                    return;
                }

                const moveLeft = keys['ArrowLeft'] || keys['KeyA'];
                const moveRight = keys['ArrowRight'] || keys['KeyD'];
                const jumpPressed = keys['Space'] || keys['ArrowUp'] || keys['KeyW'];
                const isRunning = keys['ShiftLeft'] || keys['ShiftRight'] || keys['KeyK'];

                const maxSpeed = isRunning ? 330 : 225;
                const accel = this.onGround ? 1450 : 950;
                const friction = this.onGround ? 1650 : 250;

                if (moveLeft && !moveRight) {
                    this.vx -= accel * dt;
                    if (this.vx < -maxSpeed) this.vx = -maxSpeed;
                    this.facing = -1;
                } else if (moveRight && !moveLeft) {
                    this.vx += accel * dt;
                    if (this.vx > maxSpeed) this.vx = maxSpeed;
                    this.facing = 1;
                } else {
                    if (this.vx > 0) {
                        this.vx = Math.max(0, this.vx - friction * dt);
                    } else if (this.vx < 0) {
                        this.vx = Math.min(0, this.vx + friction * dt);
                    }
                }

                if (jumpPressed && this.onGround && !this.jumpHeld) {
                    this.vy = this.isSuper ? -650 : -625;
                    this.onGround = false;
                    this.jumpHeld = true;
                    sound.jump(this.isSuper);
                }

                if (!jumpPressed) {
                    this.jumpHeld = false;
                    if (this.vy < -220) {
                        this.vy = -220;
                    }
                }

                this.vy = Math.min(MAX_FALL_SPEED, this.vy + GRAVITY * dt);

                this.moveHorizontal(dt);
                this.moveVertical(dt);

                if (this.x < cameraX) {
                    this.x = cameraX;
                    if (this.vx < 0) this.vx = 0;
                }

                // Evita ultrapassar o fim da fase
                const maxLevelX = (LEVEL_COLS - 1) * TILE_SIZE - this.w;
                if (this.x > maxLevelX) {
                    this.x = maxLevelX;
                    if (this.vx > 0) this.vx = 0;
                }

                if (this.y > LOGICAL_HEIGHT + 40) {
                    this.die();
                }

                if (!flagPole.reached && this.x + this.w >= flagPole.x && this.y + this.h >= flagPole.y) {
                    flagPole.reached = true;
                    this.winWalk = true;
                    this.vx = 0;
                    const heightBonus = Math.max(200, Math.round((flagPole.y + flagPole.height - this.y) * 5));
                    score += heightBonus + timeLeft * 10;
                    sound.win();
                }

                this.updateAnimation(dt);
            }

            moveHorizontal(dt) {
                this.x += this.vx * dt;
                const leftCol = Math.floor(this.x / TILE_SIZE);
                const rightCol = Math.floor((this.x + this.w - 0.1) / TILE_SIZE);
                const topRow = Math.floor((this.y + 3) / TILE_SIZE);
                const bottomRow = Math.floor((this.y + this.h - 3) / TILE_SIZE);

                for (let r = topRow; r <= bottomRow; r++) {
                    for (let c = leftCol; c <= rightCol; c++) {
                        if (isSolidTile(r, c)) {
                            if (this.vx > 0) {
                                this.x = c * TILE_SIZE - this.w;
                                this.vx = 0;
                            } else if (this.vx < 0) {
                                this.x = (c + 1) * TILE_SIZE;
                                this.vx = 0;
                            }
                        }
                    }
                }
            }

            moveVertical(dt) {
                this.y += this.vy * dt;
                this.onGround = false;

                const leftCol = Math.floor((this.x + 3) / TILE_SIZE);
                const rightCol = Math.floor((this.x + this.w - 3.1) / TILE_SIZE);

                if (this.vy >= 0) {
                    const bottomRow = Math.floor((this.y + this.h - 0.1) / TILE_SIZE);
                    for (let c = leftCol; c <= rightCol; c++) {
                        if (isSolidTile(bottomRow, c)) {
                            this.y = bottomRow * TILE_SIZE - this.h;
                            this.vy = 0;
                            this.onGround = true;
                        }
                    }
                } else {
                    const topRow = Math.floor(this.y / TILE_SIZE);
                    for (let c = leftCol; c <= rightCol; c++) {
                        if (isSolidTile(topRow, c)) {
                            this.y = (topRow + 1) * TILE_SIZE;
                            this.vy = 0;
                            hitBlockFromBelow(topRow, c, this.isSuper);
                            break;
                        }
                    }
                }
            }

            updateAnimation(dt) {
                if (!this.onGround) {
                    this.animFrame = 0;
                    return;
                }
                if (Math.abs(this.vx) > 15) {
                    this.animTimer += dt * (Math.abs(this.vx) / 140);
                    if (this.animTimer >= 0.14) {
                        this.animTimer = 0;
                        this.animFrame = 1 - this.animFrame;
                    }
                } else {
                    this.animFrame = 0;
                }
            }

            draw(ctx) {
                if (this.invulnerableTimer > 0 && Math.floor(this.invulnerableTimer * 16) % 2 === 0) {
                    return;
                }
                const dx = Math.round(this.x - cameraX);
                const dy = Math.round(this.y);

                ctx.save();
                if (this.facing === -1) {
                    ctx.translate(dx + this.w, dy);
                    ctx.scale(-1, 1);
                } else {
                    ctx.translate(dx, dy);
                }
                drawCharacterSprite(ctx, this.getCharId(), this.w, this.h, this.animFrame, this.onGround);
                ctx.restore();
            }
        }

        class Enemy {
            constructor(x, y, type) {
                this.x = x;
                this.y = y;
                this.type = type;
                this.w = 28;
                this.h = type === 'koopa' ? 36 : 28;
                this.vx = -58;
                this.vy = 0;
                this.dead = false;
                this.squished = false;
                this.squishTimer = 0;
                this.active = false;
                this.animTimer = 0;
                this.animFrame = 0;
            }

            update(dt) {
                if (this.dead) return;

                if (!this.active) {
                    if (this.x < cameraX + logicalWidth + 80) {
                        this.active = true;
                    } else {
                        return;
                    }
                }

                if (this.squished) {
                    this.squishTimer += dt;
                    if (this.squishTimer > 0.45) {
                        this.dead = true;
                    }
                    return;
                }

                this.vy = Math.min(MAX_FALL_SPEED, this.vy + GRAVITY * dt);

                this.x += this.vx * dt;
                const leftCol = Math.floor(this.x / TILE_SIZE);
                const rightCol = Math.floor((this.x + this.w - 0.1) / TILE_SIZE);
                const topRow = Math.floor((this.y + 3) / TILE_SIZE);
                const bottomRow = Math.floor((this.y + this.h - 3) / TILE_SIZE);

                for (let r = topRow; r <= bottomRow; r++) {
                    for (let c = leftCol; c <= rightCol; c++) {
                        if (isSolidTile(r, c)) {
                            if (this.vx > 0) {
                                this.x = c * TILE_SIZE - this.w;
                                this.vx = -Math.abs(this.vx);
                            } else if (this.vx < 0) {
                                this.x = (c + 1) * TILE_SIZE;
                                this.vx = Math.abs(this.vx);
                            }
                        }
                    }
                }

                this.y += this.vy * dt;
                const bLeft = Math.floor((this.x + 2) / TILE_SIZE);
                const bRight = Math.floor((this.x + this.w - 2.1) / TILE_SIZE);
                const bRow = Math.floor((this.y + this.h - 0.1) / TILE_SIZE);

                for (let c = bLeft; c <= bRight; c++) {
                    if (isSolidTile(bRow, c)) {
                        this.y = bRow * TILE_SIZE - this.h;
                        this.vy = 0;
                    }
                }

                if (this.y > LOGICAL_HEIGHT + 50 || this.x < cameraX - 100) {
                    this.dead = true;
                }

                this.animTimer += dt;
                if (this.animTimer > 0.2) {
                    this.animTimer = 0;
                    this.animFrame = 1 - this.animFrame;
                }
            }

            draw(ctx) {
                if (this.dead || !this.active) return;
                const dx = Math.round(this.x - cameraX);
                const dy = Math.round(this.y);

                if (this.type === 'goomba') {
                    if (this.squished) {
                        ctx.fillStyle = '#92400e';
                        ctx.fillRect(dx, dy + this.h - 10, this.w, 10);
                        ctx.fillStyle = '#fef3c7';
                        ctx.fillRect(dx + 6, dy + this.h - 8, 16, 4);
                        return;
                    }
                    ctx.fillStyle = '#92400e';
                    ctx.fillRect(dx + 4, dy, this.w - 8, 6);
                    ctx.fillRect(dx + 1, dy + 6, this.w - 2, 12);
                    ctx.fillStyle = '#fde68a';
                    ctx.fillRect(dx + 6, dy + 18, this.w - 12, 6);
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(dx + 6, dy + 8, 5, 6);
                    ctx.fillRect(dx + this.w - 11, dy + 8, 5, 6);
                    ctx.fillStyle = '#000000';
                    ctx.fillRect(dx + 8, dy + 10, 2, 4);
                    ctx.fillRect(dx + this.w - 10, dy + 10, 2, 4);
                    ctx.fillRect(dx + 5, dy + 7, 6, 2);
                    ctx.fillRect(dx + this.w - 11, dy + 7, 6, 2);

                    ctx.fillStyle = '#1f2937';
                    if (this.animFrame === 0) {
                        ctx.fillRect(dx + 2, dy + 23, 9, 5);
                        ctx.fillRect(dx + this.w - 11, dy + 22, 9, 5);
                    } else {
                        ctx.fillRect(dx + 4, dy + 22, 9, 5);
                        ctx.fillRect(dx + this.w - 13, dy + 23, 9, 5);
                    }
                } else {
                    if (this.squished) {
                        ctx.fillStyle = '#16a34a';
                        ctx.fillRect(dx + 2, dy + this.h - 16, this.w - 4, 16);
                        ctx.fillStyle = '#fef08a';
                        ctx.fillRect(dx + 4, dy + this.h - 4, this.w - 8, 4);
                        return;
                    }
                    ctx.fillStyle = '#facc15';
                    const headX = this.vx < 0 ? dx : dx + this.w - 10;
                    ctx.fillRect(headX, dy + 2, 10, 12);
                    ctx.fillStyle = '#000';
                    ctx.fillRect(headX + (this.vx < 0 ? 2 : 6), dy + 4, 2, 4);

                    ctx.fillStyle = '#16a34a';
                    ctx.fillRect(dx + 4, dy + 10, this.w - 8, 18);
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = 2;
                    ctx.strokeRect(dx + 5, dy + 11, this.w - 10, 16);

                    ctx.fillStyle = '#facc15';
                    if (this.animFrame === 0) {
                        ctx.fillRect(dx + 5, dy + 28, 7, 8);
                        ctx.fillRect(dx + this.w - 12, dy + 27, 7, 7);
                    } else {
                        ctx.fillRect(dx + 7, dy + 27, 7, 7);
                        ctx.fillRect(dx + this.w - 14, dy + 28, 7, 8);
                    }
                }
            }
        }

        class Mushroom {
            constructor(x, y) {
                this.x = x;
                this.y = y;
                this.targetY = y - TILE_SIZE;
                this.w = 28;
                this.h = 28;
                this.vx = 95;
                this.vy = 0;
                this.emerging = true;
                this.collected = false;
            }

            update(dt) {
                if (this.collected) return;

                if (this.emerging) {
                    this.y -= 55 * dt;
                    if (this.y <= this.targetY) {
                        this.y = this.targetY;
                        this.emerging = false;
                    }
                    return;
                }

                this.vy = Math.min(MAX_FALL_SPEED, this.vy + GRAVITY * dt);

                this.x += this.vx * dt;
                const leftCol = Math.floor(this.x / TILE_SIZE);
                const rightCol = Math.floor((this.x + this.w - 0.1) / TILE_SIZE);
                const topRow = Math.floor(this.y / TILE_SIZE);
                const bottomRow = Math.floor((this.y + this.h - 0.1) / TILE_SIZE);

                for (let r = topRow; r <= bottomRow; r++) {
                    for (let c = leftCol; c <= rightCol; c++) {
                        if (isSolidTile(r, c)) {
                            if (this.vx > 0) {
                                this.x = c * TILE_SIZE - this.w;
                                this.vx = -Math.abs(this.vx);
                            } else if (this.vx < 0) {
                                this.x = (c + 1) * TILE_SIZE;
                                this.vx = Math.abs(this.vx);
                            }
                        }
                    }
                }

                this.y += this.vy * dt;
                const bLeft = Math.floor((this.x + 2) / TILE_SIZE);
                const bRight = Math.floor((this.x + this.w - 2.1) / TILE_SIZE);
                const bRow = Math.floor((this.y + this.h - 0.1) / TILE_SIZE);

                for (let c = bLeft; c <= bRight; c++) {
                    if (isSolidTile(bRow, c)) {
                        this.y = bRow * TILE_SIZE - this.h;
                        this.vy = 0;
                    }
                }

                if (this.y > LOGICAL_HEIGHT + 40) {
                    this.collected = true;
                }
            }

            draw(ctx) {
                if (this.collected) return;
                const dx = Math.round(this.x - cameraX);
                const dy = Math.round(this.y);

                ctx.fillStyle = '#dc2626';
                ctx.fillRect(dx + 4, dy, this.w - 8, 5);
                ctx.fillRect(dx + 1, dy + 5, this.w - 2, 11);

                ctx.fillStyle = '#ffffff';
                ctx.fillRect(dx + 10, dy + 2, 8, 7);
                ctx.fillRect(dx + 3, dy + 7, 5, 6);
                ctx.fillRect(dx + this.w - 8, dy + 7, 5, 6);

                ctx.fillStyle = '#fde68a';
                ctx.fillRect(dx + 6, dy + 16, this.w - 12, 12);
                ctx.fillStyle = '#000';
                ctx.fillRect(dx + 9, dy + 19, 2, 5);
                ctx.fillRect(dx + this.w - 11, dy + 19, 2, 5);
            }
        }

        /**
         * ==========================================
         * 8. INTERAÇÃO COM BLOCOS E PARTÍCULAS
         * ==========================================
         */
        function isSolidTile(row, col) {
            if (col < 0 || col >= LEVEL_COLS) return true;
            if (row < 0) return false;
            if (row >= LEVEL_ROWS) return false;
            return grid[row][col] !== null;
        }

        function hitBlockFromBelow(row, col, isSuper) {
            const tile = grid[row][col];
            if (!tile) return;

            if (tile.type === 'question') {
                tile.type = 'empty';
                tile.bumpOffset = -10;
                bumpedBlocks.push(tile);

                if (tile.content === 'mushroom') {
                    items.push(new Mushroom(col * TILE_SIZE + 2, row * TILE_SIZE));
                    sound.powerupAppear();
                } else {
                    coins++;
                    score += 200;
                    floatingCoins.push({
                        x: col * TILE_SIZE + 8,
                        y: row * TILE_SIZE - 16,
                        vy: -280,
                        life: 0.45
                    });
                    sound.coin();
                }
            } else if (tile.type === 'brick') {
                if (isSuper) {
                    grid[row][col] = null;
                    score += 50;
                    sound.breakBlock();
                    spawnParticles(col * TILE_SIZE + 16, row * TILE_SIZE + 16, '#b45309', 10);
                } else {
                    tile.bumpOffset = -8;
                    bumpedBlocks.push(tile);
                    sound.bump();
                }
            } else {
                sound.bump();
            }

            const blockX = col * TILE_SIZE;
            const blockY = (row - 1) * TILE_SIZE;
            enemies.forEach(en => {
                if (!en.dead && en.active && Math.abs(en.x - blockX) < TILE_SIZE && Math.abs(en.y - blockY) < 16) {
                    en.dead = true;
                    score += 100;
                    spawnParticles(en.x + 14, en.y + 14, '#facc15', 8);
                }
            });
        }

        function spawnParticles(x, y, color, count = 8) {
            for (let i = 0; i < count; i++) {
                const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
                const speed = 80 + Math.random() * 180;
                particles.push({
                    x,
                    y,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed - 120,
                    size: 4 + Math.random() * 4,
                    color,
                    life: 0.5 + Math.random() * 0.25
                });
            }
        }

        function checkAABB(a, b) {
            return (
                a.x < b.x + b.w &&
                a.x + a.w > b.x &&
                a.y < b.y + b.h &&
                a.y + a.h > b.y
            );
        }

        /**
         * ==========================================
         * 9. RENDERIZAÇÃO DO CENÁRIO E ENTIDADES
         * ==========================================
         */
        function drawBackground() {
            ctx.fillStyle = '#5c94fc';
            ctx.fillRect(0, 0, logicalWidth, LOGICAL_HEIGHT);

            hills.forEach(hill => {
                const hx = Math.round(hill.x - cameraX * 0.45);
                if (hx + hill.width < -50 || hx > logicalWidth + 50) return;
                const baseY = 12 * TILE_SIZE;

                ctx.fillStyle = '#15803d';
                ctx.beginPath();
                ctx.moveTo(hx, baseY);
                ctx.lineTo(hx + hill.width / 2, baseY - hill.height);
                ctx.lineTo(hx + hill.width, baseY);
                ctx.closePath();
                ctx.fill();

                ctx.fillStyle = '#166534';
                ctx.fillRect(hx + hill.width / 2 - 6, baseY - hill.height + 16, 6, 10);
                ctx.fillRect(hx + hill.width / 2 + 8, baseY - hill.height + 28, 6, 10);
            });

            clouds.forEach(cloud => {
                const cx = Math.round(cloud.x - cameraX * 0.25);
                if (cx < -140 || cx > logicalWidth + 140) return;

                ctx.fillStyle = '#ffffff';
                const w = cloud.size === 2 ? 96 : 64;
                ctx.fillRect(cx + 12, cloud.y, w - 24, 16);
                ctx.fillRect(cx, cloud.y + 10, w, 16);
                ctx.fillStyle = '#dbeafe';
                ctx.fillRect(cx + 4, cloud.y + 22, w - 8, 4);
            });

            bushes.forEach(bush => {
                const bx = Math.round(bush.x - cameraX);
                const bw = bush.segments * 32;
                if (bx + bw < -40 || bx > logicalWidth + 40) return;
                const by = 12 * TILE_SIZE - 22;

                ctx.fillStyle = '#22c55e';
                ctx.fillRect(bx + 6, by, bw - 12, 10);
                ctx.fillRect(bx, by + 8, bw, 14);
                ctx.fillStyle = '#86efac';
                ctx.fillRect(bx + 10, by + 3, 10, 4);
            });
        }

        function drawTiles() {
            const startCol = Math.max(0, Math.floor(cameraX / TILE_SIZE));
            const endCol = Math.min(LEVEL_COLS - 1, Math.ceil((cameraX + logicalWidth) / TILE_SIZE));

            for (let r = 0; r < LEVEL_ROWS; r++) {
                for (let c = startCol; c <= endCol; c++) {
                    const tile = grid[r][c];
                    if (!tile) continue;

                    const x = Math.round(c * TILE_SIZE - cameraX);
                    const y = Math.round(r * TILE_SIZE + (tile.bumpOffset || 0));

                    if (tile.type === 'ground') {
                        ctx.fillStyle = '#c84c0c';
                        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
                        ctx.strokeStyle = '#000000';
                        ctx.lineWidth = 1.5;
                        ctx.strokeRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
                        ctx.fillStyle = '#fcbcb0';
                        ctx.fillRect(x + 3, y + 3, 10, 3);
                        ctx.fillRect(x + 18, y + 16, 10, 3);
                    } else if (tile.type === 'brick') {
                        ctx.fillStyle = '#b45309';
                        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
                        ctx.fillStyle = '#000000';
                        ctx.fillRect(x, y + 15, TILE_SIZE, 2);
                        ctx.fillRect(x, y + 30, TILE_SIZE, 2);
                        ctx.fillRect(x + 15, y, 2, 16);
                        ctx.fillRect(x + 7, y + 16, 2, 16);
                        ctx.fillRect(x + 23, y + 16, 2, 16);
                        ctx.fillStyle = '#f59e0b';
                        ctx.fillRect(x + 2, y + 2, 12, 2);
                        ctx.fillRect(x + 18, y + 2, 12, 2);
                    } else if (tile.type === 'question') {
                        const pulse = Math.floor(Date.now() / 220) % 3;
                        const colors = ['#f59e0b', '#fbbf24', '#d97706'];
                        ctx.fillStyle = colors[pulse];
                        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
                        ctx.strokeStyle = '#000000';
                        ctx.lineWidth = 2;
                        ctx.strokeRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);

                        ctx.fillStyle = '#78350f';
                        ctx.fillRect(x + 3, y + 3, 2, 2);
                        ctx.fillRect(x + TILE_SIZE - 5, y + 3, 2, 2);
                        ctx.fillRect(x + 3, y + TILE_SIZE - 5, 2, 2);
                        ctx.fillRect(x + TILE_SIZE - 5, y + TILE_SIZE - 5, 2, 2);

                        ctx.fillStyle = '#ffffff';
                        ctx.font = '16px "Press Start 2P"';
                        ctx.fillText('?', x + 8, y + 24);
                    } else if (tile.type === 'empty') {
                        ctx.fillStyle = '#78350f';
                        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
                        ctx.strokeStyle = '#000000';
                        ctx.lineWidth = 2;
                        ctx.strokeRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
                    } else if (tile.type === 'hard') {
                        ctx.fillStyle = '#9ca3af';
                        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
                        ctx.fillStyle = '#e5e7eb';
                        ctx.fillRect(x + 2, y + 2, TILE_SIZE - 4, 4);
                        ctx.fillRect(x + 2, y + 2, 4, TILE_SIZE - 4);
                        ctx.fillStyle = '#4b5563';
                        ctx.fillRect(x + 2, y + TILE_SIZE - 5, TILE_SIZE - 2, 4);
                        ctx.fillRect(x + TILE_SIZE - 5, y + 2, 4, TILE_SIZE - 2);
                        ctx.strokeStyle = '#000';
                        ctx.lineWidth = 1.5;
                        ctx.strokeRect(x + 0.5, y + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
                    } else if (tile.type.startsWith('pipe')) {
                        ctx.fillStyle = '#16a34a';
                        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
                        ctx.fillStyle = '#4ade80';
                        ctx.fillRect(x + 4, y, 6, TILE_SIZE);
                        ctx.fillStyle = '#14532d';
                        ctx.fillRect(x + TILE_SIZE - 6, y, 6, TILE_SIZE);
                        ctx.strokeStyle = '#000000';
                        ctx.lineWidth = 2;
                        ctx.strokeRect(x + 1, y, TILE_SIZE - 2, TILE_SIZE);
                    }
                }
            }

            // Mastro e Bandeira Final
            const poleScreenX = Math.round(flagPole.x - cameraX);
            if (poleScreenX > -60 && poleScreenX < logicalWidth + 60) {
                ctx.fillStyle = '#e5e7eb';
                ctx.fillRect(poleScreenX, flagPole.y, 6, flagPole.height);
                ctx.fillStyle = '#22c55e';
                ctx.beginPath();
                ctx.arc(poleScreenX + 3, flagPole.y, 8, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = '#16a34a';
                ctx.beginPath();
                ctx.moveTo(poleScreenX, flagPole.flagY);
                ctx.lineTo(poleScreenX - 34, flagPole.flagY + 12);
                ctx.lineTo(poleScreenX, flagPole.flagY + 24);
                ctx.closePath();
                ctx.fill();
            }

            // Castelo Final
            const castleScreenX = Math.round(castlePos.x - cameraX);
            if (castleScreenX > -160 && castleScreenX < logicalWidth + 160) {
                const cy = castlePos.y;
                ctx.fillStyle = '#b45309';
                ctx.fillRect(castleScreenX, cy + 48, 128, 112);
                ctx.fillRect(castleScreenX + 24, cy + 16, 80, 40);

                for (let i = 0; i < 4; i++) {
                    ctx.fillRect(castleScreenX + i * 34, cy + 36, 22, 14);
                }
                for (let i = 0; i < 3; i++) {
                    ctx.fillRect(castleScreenX + 26 + i * 30, cy + 4, 18, 14);
                }

                ctx.fillStyle = '#000000';
                ctx.fillRect(castleScreenX + 48, cy + 104, 32, 56);
                ctx.fillRect(castleScreenX + 40, cy + 36, 14, 20);
                ctx.fillRect(castleScreenX + 74, cy + 36, 14, 20);
            }
        }

        /**
         * ==========================================
         * 10. LOOP PRINCIPAL DO JOGO
         * ==========================================
         */
        let player = new Player(3 * TILE_SIZE, 10 * TILE_SIZE);

        function updateHUD() {
            const p1Name = CHARACTERS[selectedCharIndexP1].name;
            document.getElementById('hud-char-name').textContent = p1Name;
            document.getElementById('hud-score').textContent = String(score).padStart(6, '0');
            document.getElementById('hud-coins').textContent = 'x' + String(coins).padStart(2, '0');
            document.getElementById('hud-time').textContent = String(Math.max(0, Math.ceil(timeLeft))).padStart(3, '0');
        }

        function update(dt) {
            if (gameState !== 'PLAYING') return;

            if (!player.dead && !flagPole.reached) {
                timeAccumulator += dt;
                if (timeAccumulator >= 1) {
                    timeAccumulator -= 1;
                    timeLeft--;
                    if (timeLeft <= 0) {
                        timeLeft = 0;
                        player.die();
                    }
                }
            }

            player.update(dt);

            if (!player.dead) {
                const targetCam = player.x - logicalWidth * 0.36;
                if (targetCam > cameraX) {
                    cameraX = Math.min(targetCam, LEVEL_COLS * TILE_SIZE - logicalWidth);
                }
            }

            if (flagPole.reached && flagPole.flagY < flagPole.y + flagPole.height - 28) {
                flagPole.flagY += 180 * dt;
            }

            for (let i = bumpedBlocks.length - 1; i >= 0; i--) {
                const b = bumpedBlocks[i];
                b.bumpOffset += 50 * dt;
                if (b.bumpOffset >= 0) {
                    b.bumpOffset = 0;
                    bumpedBlocks.splice(i, 1);
                }
            }

            enemies.forEach(enemy => {
                enemy.update(dt);
                if (!enemy.dead && !enemy.squished && !player.dead && !player.winWalk && checkAABB(player, enemy)) {
                    const playerBottom = player.y + player.h;
                    const isStomp = player.vy > 0 && playerBottom <= enemy.y + enemy.h * 0.65;
                    if (isStomp) {
                        enemy.squished = true;
                        player.y = enemy.y - player.h;
                        player.vy = -340;
                        score += 100;
                        sound.stomp();
                    } else {
                        player.takeDamage();
                    }
                }
            });

            items.forEach(item => {
                item.update(dt);
                if (!item.collected && !player.dead && checkAABB(player, item)) {
                    item.collected = true;
                    player.grow();
                }
            });

            for (let i = floatingCoins.length - 1; i >= 0; i--) {
                const fc = floatingCoins[i];
                fc.y += fc.vy * dt;
                fc.vy += 900 * dt;
                fc.life -= dt;
                if (fc.life <= 0) {
                    floatingCoins.splice(i, 1);
                }
            }

            for (let i = particles.length - 1; i >= 0; i--) {
                const pt = particles[i];
                pt.x += pt.vx * dt;
                pt.y += pt.vy * dt;
                pt.vy += 800 * dt;
                pt.life -= dt;
                if (pt.life <= 0) {
                    particles.splice(i, 1);
                }
            }

            updateHUD();
        }

        function draw() {
            drawBackground();
            drawTiles();

            items.forEach(item => item.draw(ctx));
            enemies.forEach(enemy => enemy.draw(ctx));
            player.draw(ctx);

            floatingCoins.forEach(fc => {
                const fx = Math.round(fc.x - cameraX);
                const fy = Math.round(fc.y);
                ctx.fillStyle = '#facc15';
                ctx.fillRect(fx, fy, 14, 18);
                ctx.strokeStyle = '#000';
                ctx.lineWidth = 1.5;
                ctx.strokeRect(fx, fy, 14, 18);
            });

            particles.forEach(pt => {
                ctx.fillStyle = pt.color;
                ctx.fillRect(Math.round(pt.x - cameraX), Math.round(pt.y), pt.size, pt.size);
            });
        }

        let lastTime = 0;
        function gameLoop(timestamp) {
            const dt = Math.min(0.05, (timestamp - lastTime) / 1000 || 0);
            lastTime = timestamp;

            update(dt);
            draw();
            drawPreviewSprites();

            requestAnimationFrame(gameLoop);
        }

        /**
         * ==========================================
         * 11. INTERFACE DE SELEÇÃO E EDIÇÃO
         * ==========================================
         */
        let previewCanvases = [];

        function renderCharacterCards() {
            const gridEl = document.getElementById('char-grid');
            gridEl.innerHTML = '';
            previewCanvases = [];

            CHARACTERS.forEach((char, idx) => {
                const card = document.createElement('div');
                const isP1 = idx === selectedCharIndexP1;
                card.className = 'char-card' + (isP1 ? ' selected-p1' : '');

                if (isP1) {
                    const b1 = document.createElement('span');
                    b1.className = 'badge-p1';
                    b1.textContent = 'P1';
                    card.appendChild(b1);
                }

                const pCanvas = document.createElement('canvas');
                pCanvas.width = 36;
                pCanvas.height = 44;
                pCanvas.className = 'char-preview-canvas';

                const label = document.createElement('span');
                label.className = 'char-name';
                label.textContent = char.name;

                card.appendChild(pCanvas);
                card.appendChild(label);

                card.addEventListener('click', () => {
                    sound.coin();
                    selectedCharIndexP1 = idx;
                    renderCharacterCards();
                    updateEditButtonLabel();
                    updateHUD();
                });

                gridEl.appendChild(card);
                previewCanvases.push({ canvas: pCanvas, charId: char.id });
            });
        }

        function drawPreviewSprites() {
            if (gameState !== 'START') return;
            const frame = Math.floor(Date.now() / 260) % 2;
            previewCanvases.forEach(item => {
                const pCtx = item.canvas.getContext('2d');
                pCtx.clearRect(0, 0, item.canvas.width, item.canvas.height);
                const h = item.charId === 'paulo' ? 42 : 38;
                const yOff = item.canvas.height - h - 2;
                pCtx.save();
                pCtx.translate(4, yOff);
                drawCharacterSprite(pCtx, item.charId, 28, h, frame, true);
                pCtx.restore();
            });
        }

        // Modal de Personalização para Qualquer Personagem
        const shirtColors = ['#18181b', '#dc2626', '#2563eb', '#16a34a', '#f59e0b', '#f8fafc', '#d6cbb8', '#1e2226'];
        const pantsColors = ['#1e293b', '#0f172a', '#2563eb', '#78350f', '#c2a878', '#374151'];
        const skinColors  = ['#fca5a5', '#f1c27d', '#d9a47e', '#dcb090', '#c68e6b', '#8d5524'];

        function renderEditorPreview() {
            const edCanvas = document.getElementById('friend-editor-preview');
            const eCtx = edCanvas.getContext('2d');
            eCtx.clearRect(0, 0, edCanvas.width, edCanvas.height);
            const h = tempEditConfig.id === 'paulo' ? 42 : 38;
            const yOff = edCanvas.height - h - 4;
            eCtx.save();
            eCtx.translate(6, yOff);
            drawCharacterSprite(eCtx, tempEditConfig.id, 28, h, 0, true, tempEditConfig);
            eCtx.restore();
        }

        function initPalettes() {
            const buildSwatches = (containerId, colors, currentVal, onSelect) => {
                const box = document.getElementById(containerId);
                box.innerHTML = '';
                colors.forEach(col => {
                    const sw = document.createElement('div');
                    sw.className = 'swatch' + (col === currentVal ? ' active' : '');
                    sw.style.backgroundColor = col;
                    sw.addEventListener('click', () => {
                        onSelect(col);
                        buildSwatches(containerId, colors, col, onSelect);
                        renderEditorPreview();
                    });
                    box.appendChild(sw);
                });
            };

            buildSwatches('shirt-palette', shirtColors, tempEditConfig.shirtColor, c => tempEditConfig.shirtColor = c);
            buildSwatches('pants-palette', pantsColors, tempEditConfig.pantsColor, c => tempEditConfig.pantsColor = c);
            buildSwatches('skin-palette', skinColors, tempEditConfig.skinColor, c => tempEditConfig.skinColor = c);
        }

        function updateEditButtonLabel() {
            const curName = CHARACTERS[selectedCharIndexP1].name;
            document.getElementById('open-custom-btn').textContent = `✏️ EDITAR ${curName}`;
        }

        document.getElementById('open-custom-btn').addEventListener('click', () => {
            editingCharIndex = selectedCharIndexP1;
            tempEditConfig = { ...CHARACTERS[editingCharIndex] };
            document.getElementById('modal-editor-title').textContent = `EDITAR ${tempEditConfig.name}`;
            document.getElementById('friend-name-input').value = tempEditConfig.name;
            document.getElementById('toggle-glasses-btn').textContent = tempEditConfig.glasses ? 'SIM' : 'NÃO';
            initPalettes();
            renderEditorPreview();
            document.getElementById('custom-modal').classList.remove('hidden');
        });

        document.getElementById('toggle-glasses-btn').addEventListener('click', (e) => {
            tempEditConfig.glasses = !tempEditConfig.glasses;
            e.target.textContent = tempEditConfig.glasses ? 'SIM' : 'NÃO';
            renderEditorPreview();
        });

        document.getElementById('reset-char-btn').addEventListener('click', () => {
            const charId = tempEditConfig.id;
            tempEditConfig = { id: charId, ...DEFAULT_CHAR_STYLES[charId] };
            document.getElementById('friend-name-input').value = tempEditConfig.name;
            document.getElementById('toggle-glasses-btn').textContent = tempEditConfig.glasses ? 'SIM' : 'NÃO';
            initPalettes();
            renderEditorPreview();
        });

        document.getElementById('save-friend-btn').addEventListener('click', () => {
            const rawName = document.getElementById('friend-name-input').value.trim().toUpperCase();
            tempEditConfig.name = rawName || DEFAULT_CHAR_STYLES[tempEditConfig.id].name;
            CHARACTERS[editingCharIndex] = { ...tempEditConfig };
            document.getElementById('custom-modal').classList.add('hidden');
            renderCharacterCards();
            updateEditButtonLabel();
            updateHUD();
        });

        document.getElementById('close-custom-btn').addEventListener('click', () => {
            document.getElementById('custom-modal').classList.add('hidden');
        });

        function startNewGame() {
            sound.init();
            // Limpa teclas presas ao iniciar
            for (const k in keys) keys[k] = false;

            score = 0;
            coins = 0;
            timeLeft = 400;
            timeAccumulator = 0;
            cameraX = 0;

            buildLevel();
            player.reset();
            updateHUD();

            document.getElementById('start-screen').classList.add('hidden');
            document.getElementById('gameover-screen').classList.add('hidden');
            document.getElementById('victory-screen').classList.add('hidden');
            gameState = 'PLAYING';
        }

        function returnToCharSelect() {
            gameState = 'START';
            document.getElementById('gameover-screen').classList.add('hidden');
            document.getElementById('victory-screen').classList.add('hidden');
            document.getElementById('start-screen').classList.remove('hidden');
            renderCharacterCards();
            updateEditButtonLabel();
        }

        document.getElementById('start-btn').addEventListener('click', startNewGame);
        document.getElementById('restart-btn').addEventListener('click', startNewGame);
        document.getElementById('play-again-btn').addEventListener('click', startNewGame);
        document.getElementById('gameover-char-btn').addEventListener('click', returnToCharSelect);
        document.getElementById('victory-char-btn').addEventListener('click', returnToCharSelect);

        document.getElementById('mute-btn').addEventListener('click', () => {
            sound.muted = !sound.muted;
            document.getElementById('mute-btn').textContent = sound.muted ? 'SOM: OFF' : 'SOM: ON';
        });

        // Teclado
        window.addEventListener('keydown', e => {
            if (document.activeElement && document.activeElement.tagName === 'INPUT') return;

            const code = e.code;
            if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
                e.preventDefault();
            }

            if (gameState === 'START' && document.getElementById('custom-modal').classList.contains('hidden')) {
                if (code === 'ArrowRight' || code === 'KeyD') {
                    selectedCharIndexP1 = (selectedCharIndexP1 + 1) % CHARACTERS.length;
                    renderCharacterCards();
                    updateEditButtonLabel();
                    updateHUD();
                } else if (code === 'ArrowLeft' || code === 'KeyA') {
                    selectedCharIndexP1 = (selectedCharIndexP1 - 1 + CHARACTERS.length) % CHARACTERS.length;
                    renderCharacterCards();
                    updateEditButtonLabel();
                    updateHUD();
                } else if (code === 'Enter') {
                    startNewGame();
                }
            }

            keys[code] = true;
        });

        window.addEventListener('keyup', e => {
            keys[e.code] = false;
        });

        // Evita que o personagem continue andando ao minimizar ou trocar de aba
        window.addEventListener('blur', () => {
            for (const k in keys) keys[k] = false;
            document.querySelectorAll('.touch-btn').forEach(b => b.classList.remove('pressed'));
        });
        // Controles Virtuais Multi-Toque (Celular e Tablet)
        function bindTouchButton(btnId, keyCode) {
            const btn = document.getElementById(btnId);
            const press = (e) => {
                e.preventDefault();
                sound.init();
                keys[keyCode] = true;
                btn.classList.add('pressed');
            };
            const release = (e) => {
                e.preventDefault();
                keys[keyCode] = false;
                btn.classList.remove('pressed');
            };
            btn.addEventListener('touchstart', press, { passive: false });
            btn.addEventListener('touchend', release, { passive: false });
            btn.addEventListener('touchcancel', release, { passive: false });
            btn.addEventListener('mousedown', press);
            btn.addEventListener('mouseup', release);
            btn.addEventListener('mouseleave', release);
        }

        bindTouchButton('btn-left', 'ArrowLeft');
        bindTouchButton('btn-right', 'ArrowRight');
        bindTouchButton('btn-jump', 'Space');
        bindTouchButton('btn-run', 'ShiftLeft');

        // Inicialização
        window.onload = function () {
            buildLevel();
            renderCharacterCards();
            updateEditButtonLabel();
            updateHUD();
            requestAnimationFrame(gameLoop);
        };