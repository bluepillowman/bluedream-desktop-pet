type PetState = "idle" | "walk" | "hack" | "listen" | "sleep" | "air";
type EmoteKind =
	| "none"
	| "music"
	| "love"
	| "shock"
	| "dizzy"
	| "sweat"
	| "sparkle"
	| "vein"
	| "sleep";

interface PetForm {
	id: string;
	label: string;
	stackHeightRatio: number;
	emoteDrop: number;
}

interface PetDefinition {
	id: string;
	label: string;
	ariaLabel: string;
	spriteFile: string;
	frameSize: number;
	desktopSize: number;
	mobileSize: number;
	kindStyle: "humanoid" | "hover";
	hasEmote: boolean;
	emoteOffsetDesktop: [number, number];
	emoteOffsetMobile: [number, number];
	defaultVx: number;
	defaultFacing: 1 | -1;
	startOffsetX: number;
	stackLine: string;
	lines: string[];
	forms?: readonly [PetForm, PetForm];
}

interface PetActor {
	def: PetDefinition;
	id: string;
	el: HTMLElement;
	canvas: HTMLCanvasElement;
	ctx: CanvasRenderingContext2D;
	emoteCanvas: HTMLCanvasElement | null;
	emoteCtx: CanvasRenderingContext2D | null;
	displayWidth: number;
	displayHeight: number;
	sheet: HTMLImageElement | null;
	formIndex: 0 | 1;
	tapTimer: number;
	x: number;
	y: number;
	vx: number;
	vy: number;
	facing: 1 | -1;
	state: PetState;
	stateTimer: number;
	animPhase: number;
	scaleX: number;
	scaleY: number;
	carrier: string | null;
	emoteKind: EmoteKind;
	emoteTimer: number;
	lastEmoteFrame: number;
	lineIndex: number;
	dragging: boolean;
	dragSeconds: number;
	dragOffsetX: number;
	dragOffsetY: number;
	lastPointerX: number;
	lastPointerY: number;
	dragMoved: boolean;
	pointerVx: number;
	pointerVy: number;
}

const BUILTIN_PETS: PetDefinition[] = [
	{
		id: "navi",
		label: "NAVI",
		ariaLabel: "Oracle 像素伙伴 NAVI，可拖拽、叠叠乐或连击触发彩蛋",
		spriteFile: "navi-sheet.png",
		frameSize: 32,
		desktopSize: 96,
		mobileSize: 64,
		kindStyle: "humanoid",
		hasEmote: true,
		emoteOffsetDesktop: [62, -6],
		emoteOffsetMobile: [42, -4],
		defaultVx: 24,
		defaultFacing: 1,
		startOffsetX: 0,
		stackLine: "高空棱镜视野已锁定 ★",
		lines: [
			"Oracle 导航上线，支援就交给我吧！",
			"我能跟着网易云里的音乐一起打拍子 ♪",
			"嘿咻！试着把我叠到黑曜浮游机上面？",
			"星图扫描完毕，今天也是适合写代码的好天气~",
			"写代码别忘了保存和喝水 (｡•̀ᴗ-)✧",
			"连续猛戳四下会触发全息极光彩蛋哦！",
		],
	},
	{
		id: "miku",
		label: "MIKU",
		ariaLabel:
			"电子歌姬像素伙伴 MIKU，可拖拽、弹全息琴键或叠叠乐",
		spriteFile: "miku-sheet.png",
		frameSize: 32,
		desktopSize: 96,
		mobileSize: 64,
		kindStyle: "humanoid",
		hasEmote: true,
		emoteOffsetDesktop: [62, -6],
		emoteOffsetMobile: [42, -4],
		defaultVx: -20,
		defaultFacing: -1,
		startOffsetX: 184,
		stackLine: "站上最高舞台啦 ♪",
		lines: [
			"01 号电子歌姬 MIKU 报到，今天想听什么歌？♪",
			"网易云开始放歌的话，我也想一起打拍子！",
			"葱色声波调音完毕 ★ 随时准备开演！",
			"试着把我和 NAVI 一起叠在浮游机上吧！",
			"在托盘点「全息表演」，我会拿出合成器伴奏哦 ♪",
			"连续点四下解锁全息演唱会极光模式！",
		],
	},
	{
		id: "pod",
		label: "POD",
		ariaLabel: "黑曜棱镜浮游机 POD，可拖拽、叠叠乐或点击互动",
		spriteFile: "pod-sheet.png",
		frameSize: 24,
		desktopSize: 72,
		mobileSize: 48,
		kindStyle: "hover",
		hasEmote: true,
		emoteOffsetDesktop: [46, -8],
		emoteOffsetMobile: [30, -6],
		defaultVx: -16,
		defaultFacing: -1,
		startOffsetX: 94,
		stackLine: "浮游机顶层承托稳定！",
		lines: [
			"POD-042 待命中 · 全向光学雷达在线",
			"正在扫描桌面地形，随时可以起飞。",
			"机顶承重稳定，欢迎进行像素叠叠乐~",
			"棱镜护盾能量 100%，全航线巡航正常",
		],
	},
	{
		id: "rimuru",
		label: "RIMURU",
		ariaLabel: "利姆鲁，连续点击两次切换形态",
		spriteFile: "rimuru-sheet.png",
		frameSize: 32,
		desktopSize: 96,
		mobileSize: 64,
		kindStyle: "humanoid",
		hasEmote: true,
		emoteOffsetDesktop: [62, -6],
		emoteOffsetMobile: [42, -4],
		defaultVx: 22,
		defaultFacing: 1,
		startOffsetX: 272,
		stackLine: "这儿视野真不错！",
		lines: [
			"我叫利姆鲁，今天也来这里散散步！",
			"人形和史莱姆，想看哪个就连续点我两下。",
			"桌面够大，想把我拖到哪儿？",
		],
		forms: [
			{ id: "human", label: "人形", stackHeightRatio: 0.78, emoteDrop: 0 },
			{
				id: "slime",
				label: "史莱姆形态",
				stackHeightRatio: 0.43,
				emoteDrop: 0.36,
			},
		],
	},
];

const STORAGE_MODE_KEY = "bluedream-oracle-mode";
const STORAGE_REST_KEY = "bluedream-oracle-rest";
const DOUBLE_TAP_MS = 380;

function getFormStorageKey(id: string): string {
	return `bluedream-oracle-${id}-form`;
}

const EMOTE_FRAMES: Record<Exclude<EmoteKind, "none">, number> = {
	music: 0,
	love: 2,
	shock: 3,
	dizzy: 4,
	sweat: 5,
	sparkle: 6,
	vein: 7,
	sleep: 8,
};

function loadSprite(src: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const img = new Image();
		img.decoding = "async";
		img.onload = () => resolve(img);
		img.onerror = () => reject(new Error(`Failed to load sprite: ${src}`));
		img.src = src;
	});
}

export class BlogOraclePet extends HTMLElement {
	private definitions: PetDefinition[] = [];
	private rosterSourceKey = "";
	private disabledActors = new Set<string>();
	private actorListeners?: AbortController;
	private stage?: HTMLElement;
	private actorsHost?: HTMLElement;
	private hud?: HTMLElement;
	private hudText?: HTMLElement;
	private lyricBubble?: HTMLElement;
	private lyricText?: HTMLElement;
	private lyricTranslation?: HTMLElement;
	private emoteSheet: HTMLImageElement | null = null;
	private actors = new Map<string, PetActor>();
	private actorList: PetActor[] = [];
	private reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
	private listeners?: AbortController;
	private rafId = 0;
	private lastTs = 0;
	private idleSeconds = 0;
	private emotePhase = 0;
	private musicPlaying = false;
	private activeMode = "all";
	private overdrive = false;
	private clickTimes: number[] = [];
	private hudTimer = 0;
	private hudTargetId = "navi";
	private hackBurstTimer = 0;

	private getModes(): string[] {
		return [...this.definitions.filter((def) => !this.disabledActors.has(def.id)).map((def) => def.id), "off", "all"];
	}

	private isResting(): boolean {
		return this.activeMode === "off";
	}

	private isActorVisible(actorId: string): boolean {
		if (this.activeMode === "off" || this.disabledActors.has(actorId)) return false;
		if (this.activeMode === "all") return true;
		return this.activeMode === actorId;
	}

	connectedCallback() {
		this.stage =
			this.querySelector<HTMLElement>("[data-oracle-stage]") ?? undefined;
		this.actorsHost =
			this.querySelector<HTMLElement>("[data-oracle-actors]") ?? undefined;
		this.hud =
			this.querySelector<HTMLElement>("[data-oracle-hud]") ?? undefined;
		this.hudText =
			this.querySelector<HTMLElement>("[data-oracle-text]") ?? undefined;
		this.lyricBubble =
			this.querySelector<HTMLElement>("[data-oracle-lyric-bubble]") ??
			undefined;
		this.lyricText =
			this.querySelector<HTMLElement>("[data-oracle-lyric-text]") ?? undefined;
		this.lyricTranslation =
			this.querySelector<HTMLElement>("[data-oracle-lyric-translation]") ?? undefined;

		if (!this.stage || !this.actorsHost) return;

		this.listeners = new AbortController();
		const { signal } = this.listeners;


		window.addEventListener("resize", this.handleResize, {
			passive: true,
			signal,
		});
		window.addEventListener("bluedream:perform", this.perform, { signal });
		document.addEventListener("visibilitychange", this.syncPlayback, {
			signal,
		});
		this.reduced.addEventListener("change", this.syncPlayback, { signal });

		this.activeMode = this.resolveInitialMode();
		this.dataset.mode = this.activeMode;
		window.petDesktop.setMode(this.activeMode);
		this.reloadActors();
	}

	setRoster(roster: PetRosterItem[]) {
		const nextKey = JSON.stringify(roster.map(({ id, name, layout, sprite }) => [id, name, layout, sprite]));
		this.disabledActors = new Set(roster.filter((item) => !item.enabled).map((item) => item.id));
		const needsReload = nextKey !== this.rosterSourceKey;
		if (needsReload) {
			this.rosterSourceKey = nextKey;
			this.definitions = roster.map((item, index) => {
				const builtin = BUILTIN_PETS.find((pet) => pet.id === item.id);
				if (builtin) return { ...builtin, label: item.name, spriteFile: item.sprite };
				const base = BUILTIN_PETS.find((pet) =>
					pet.id === (item.layout === "hover" ? "pod" : item.layout === "dual" ? "rimuru" : "navi"))!;
				return {
					...base,
					id: item.id,
					label: item.name,
					ariaLabel: `${item.name}，可以点击和拖拽`,
					spriteFile: item.sprite,
					startOffsetX: 76 * index,
					stackLine: "这里的视野真不错！",
					lines: [`${item.name} 来桌面上散步啦！`, "可以把我拖到其他伙伴身上哦！"],
				};
			});
		}
		const savedMode = this.resolveInitialMode();
		if (savedMode !== this.activeMode) {
			this.setMode(savedMode);
			if (!needsReload) return;
		}
		if (needsReload) this.reloadActors();
		else {
			this.applyModeState();
			this.drawAll();
			this.renderPositions();
			this.syncPlayback();
		}
	}

	private reloadActors() {
		for (const actor of this.actorList) this.clearPendingTap(actor);
		this.actorListeners?.abort();
		const { signal } = this.actorListeners = new AbortController();

		this.buildActors();
		for (const actor of this.actorList) this.bindActor(actor, signal);
		this.applyModeState();
		this.renderPositions();

		const petBase = this.dataset.petBase ?? "/pets/";
		const sources = [
			{ id: "emotes", path: `${petBase}emotes-sheet.png` },
			...this.definitions.map((def) => ({
				id: def.id,
				path: def.spriteFile.startsWith("/") ? def.spriteFile : `${petBase}${def.spriteFile}`,
			})),
		];
		for (const source of sources) {
			void loadSprite(source.path).then((image) => {
				if (signal.aborted) return;
				if (source.id === "emotes") this.emoteSheet = image;
				else {
					const actor = this.actors.get(source.id);
					if (actor) actor.sheet = image;
				}
				this.drawAll();
				this.syncPlayback();
			}).catch((error: unknown) => console.error("Failed to load pet sprite", error));
		}
	}

	disconnectedCallback() {
		this.listeners?.abort();
		this.actorListeners?.abort();
		cancelAnimationFrame(this.rafId);
		this.rafId = 0;
		window.clearTimeout(this.hudTimer);
		window.clearTimeout(this.hackBurstTimer);
		for (const actor of this.actorList) this.clearPendingTap(actor);
	}

	private resolveInitialMode(): string {
		const saved = localStorage.getItem(STORAGE_MODE_KEY);
		const modes = this.getModes();
		if (saved && modes.includes(saved)) return saved;
		if (localStorage.getItem(STORAGE_REST_KEY) === "1") return "off";
		return "all";
	}

	private buildActors() {
		if (!this.actorsHost) return;
		this.actorsHost.innerHTML = "";
		this.actors.clear();
		this.actorList = [];

		const width = window.innerWidth;
		const baseStartX = Math.max(120, Math.min(width - 180, width * 0.16));

		for (const def of this.definitions) {
			const el = document.createElement("div");
			el.className = `oracle-actor oracle-actor-${def.id}`;
			el.dataset.actor = def.id;
			el.setAttribute("role", "button");
			el.tabIndex = 0;
			el.setAttribute("aria-label", def.ariaLabel);
			el.style.setProperty("--pet-size", `${def.desktopSize}px`);
			el.style.setProperty("--pet-mobile-size", `${def.mobileSize}px`);
			el.style.setProperty("--emote-left", `${def.emoteOffsetDesktop[0]}px`);
			el.style.setProperty("--emote-top", `${def.emoteOffsetDesktop[1]}px`);
			el.style.setProperty(
				"--emote-mobile-left",
				`${def.emoteOffsetMobile[0]}px`,
			);
			el.style.setProperty(
				"--emote-mobile-top",
				`${def.emoteOffsetMobile[1]}px`,
			);

			let emoteCanvas: HTMLCanvasElement | null = null;
			let emoteCtx: CanvasRenderingContext2D | null = null;
			if (def.hasEmote) {
				emoteCanvas = document.createElement("canvas");
				emoteCanvas.className = "oracle-emote";
				emoteCanvas.width = 16;
				emoteCanvas.height = 16;
				emoteCanvas.setAttribute("aria-hidden", "true");
				emoteCtx = emoteCanvas.getContext("2d");
				el.appendChild(emoteCanvas);
			}

			const bodyCanvas = document.createElement("canvas");
			bodyCanvas.className = "oracle-body";
			bodyCanvas.width = def.frameSize;
			bodyCanvas.height = def.frameSize;
			const bodyCtx = bodyCanvas.getContext("2d");
			if (!bodyCtx) continue;
			el.appendChild(bodyCanvas);

			this.actorsHost.appendChild(el);

			const isMobileViewport = window.innerWidth <= 640;
			const initialDisplay = isMobileViewport
				? def.mobileSize
				: def.desktopSize;
			const startX = Math.min(
				width - initialDisplay - 24,
				baseStartX + def.startOffsetX * (isMobileViewport ? 0.62 : 1),
			);
			const savedForm = def.forms
				? localStorage.getItem(getFormStorageKey(def.id))
				: null;

			const actor: PetActor = {
				def,
				id: def.id,
				el,
				canvas: bodyCanvas,
				ctx: bodyCtx,
				emoteCanvas,
				emoteCtx,
				displayWidth: bodyCanvas.clientWidth || initialDisplay,
				displayHeight: bodyCanvas.clientHeight || initialDisplay,
				sheet: null,
				formIndex: def.forms?.[1].id === savedForm ? 1 : 0,
				tapTimer: 0,
				x: this.clampX(startX, initialDisplay),
				y: 0,
				vx: def.defaultVx,
				vy: 0,
				facing: def.defaultFacing,
				state: def.kindStyle === "humanoid" ? "walk" : "idle",
				stateTimer: 3.4,
				animPhase: def.id === "pod" ? 1.1 : 0,
				scaleX: 1,
				scaleY: 1,
				carrier: null,
				emoteKind: "none",
				emoteTimer: 0,
				lastEmoteFrame: -2,
				lineIndex: 0,
				dragging: false,
				dragSeconds: 0,
				dragOffsetX: 0,
				dragOffsetY: 0,
				lastPointerX: 0,
				lastPointerY: 0,
				dragMoved: false,
				pointerVx: 0,
				pointerVy: 0,
			};

			this.updateActorForm(actor);
			this.actors.set(def.id, actor);
			this.actorList.push(actor);
		}
	}

	private getPreferredSpeakerId(): string | null {
		for (const id of ["navi", "miku"]) {
			if (this.actors.has(id) && this.isActorVisible(id)) return id;
		}
		return this.getFirstVisibleActorId();
	}

	private getFirstVisibleActorId(): string | null {
		for (const actor of this.actorList) {
			if (this.isActorVisible(actor.id)) return actor.id;
		}
		return null;
	}

	private showActorEmote(actor: PetActor, kind: EmoteKind, duration: number) {
		if (!actor.def.hasEmote) return;
		actor.emoteKind = kind;
		actor.emoteTimer = duration;
		actor.lastEmoteFrame = -2;
	}

	private bindActor(actor: PetActor, signal: AbortSignal) {
		let pointerId: number | null = null;
		const startDrag = () => {
			this.clearPendingTap(actor);
			actor.dragging = true;
			actor.dragSeconds = 0;
			actor.carrier = null;

			for (const other of this.actorList) {
				if (other.carrier === actor.id) {
					other.carrier = null;
					other.vy = -40;
				}
			}
			actor.state = "air";
			actor.vx = 0;
			actor.vy = 0;
			actor.pointerVx = 0;
			actor.pointerVy = 0;
			actor.el.classList.add("is-dragging");
			this.showActorEmote(actor, "shock", 1.2);
			this.ensureRunning();
		};

		actor.el.addEventListener(
			"pointerdown",
			(event) => {
				if (!event.isPrimary || event.button !== 0 || pointerId !== null)
					return;
				pointerId = event.pointerId;
				this.idleSeconds = 0;
				actor.dragMoved = false;
				actor.lastPointerX = event.clientX;
				actor.lastPointerY = event.clientY;
				const rect = actor.el.getBoundingClientRect();
				actor.dragOffsetX = event.clientX - rect.left;
				actor.dragOffsetY = event.clientY - rect.top;
				actor.el.setPointerCapture(event.pointerId);
				if (!actor.def.forms) startDrag();
			},
			{ signal },
		);

		actor.el.addEventListener(
			"pointermove",
			(event) => {
				if (pointerId !== event.pointerId || !this.isActorVisible(actor.id))
					return;
				const dx = event.clientX - actor.lastPointerX;
				const dy = event.clientY - actor.lastPointerY;
				if (!actor.dragging) {
					if (Math.hypot(dx, dy) <= 5) return;
					startDrag();
				}
				if (Math.hypot(dx, dy) > 2) actor.dragMoved = true;

				const targetX = event.clientX - actor.dragOffsetX;
				const floorTop = window.innerHeight - actor.displayHeight - 10;
				const targetY = Math.min(
					0,
					event.clientY - actor.dragOffsetY - floorTop,
				);

				actor.pointerVx = Math.max(-420, Math.min(420, dx * 26));
				actor.pointerVy = Math.max(-420, Math.min(420, dy * 26));
				if (Math.abs(dx) > 1.5) actor.facing = dx > 0 ? 1 : -1;
				actor.x = this.clampX(targetX, actor.displayWidth);
				actor.y = Math.max(-(floorTop - 8), targetY);
				actor.lastPointerX = event.clientX;
				actor.lastPointerY = event.clientY;

				this.renderPositions();
			},
			{ signal },
		);

		const release = (event: PointerEvent) => {
			if (event.pointerId !== pointerId) return;
			pointerId = null;
			actor.dragging = false;
			actor.dragSeconds = 0;
			actor.el.classList.remove("is-dragging");
			if (actor.el.hasPointerCapture(event.pointerId)) {
				actor.el.releasePointerCapture(event.pointerId);
			}

			if (event.type !== "pointerup" || !this.isActorVisible(actor.id)) {
				this.clearPendingTap(actor);
				return;
			}
			if (!actor.dragMoved) {
				this.handleTap(actor);
				return;
			}

			if (this.tryStack(actor)) return;

			actor.vx = actor.pointerVx * 0.45;
			actor.vy = Math.min(80, actor.pointerVy * 0.45);
			actor.state = actor.y < -2 ? "air" : "idle";
			actor.stateTimer = 1.6;
		};

		actor.el.addEventListener("pointerup", release, { signal });
		actor.el.addEventListener("pointercancel", release, { signal });
		actor.el.addEventListener("lostpointercapture", release, { signal });
		actor.el.addEventListener(
			"keydown",
			(event) => {
				if (event.key !== "Enter" && event.key !== " ") return;
				event.preventDefault();
				if (!event.repeat && pointerId === null) this.handleTap(actor);
			},
			{ signal },
		);
	}

	private stackHeightFor(base: PetActor): number {
		const form = base.def.forms?.[base.formIndex];
		if (form) return Math.round(base.displayHeight * form.stackHeightRatio);
		return base.def.kindStyle === "hover"
			? Math.round(base.displayHeight * 0.68)
			: Math.round(base.displayHeight * 0.78);
	}

	private stackDepth(actor: PetActor): number {
		let depth = 0;
		let cur: PetActor | undefined = actor;
		const seen = new Set<string>();
		while (cur?.carrier && !seen.has(cur.id)) {
			seen.add(cur.id);
			cur = this.actors.get(cur.carrier);
			if (cur) depth += 1;
		}
		return depth;
	}

	private wouldCreateStackCycle(
		riderId: string,
		candidateBaseId: string,
	): boolean {
		let curId: string | null = candidateBaseId;
		const seen = new Set<string>();
		while (curId && !seen.has(curId)) {
			if (curId === riderId) return true;
			seen.add(curId);
			curId = this.actors.get(curId)?.carrier ?? null;
		}
		return false;
	}

	private tryStack(actor: PetActor): boolean {
		const actorCenter = actor.x + actor.displayWidth / 2;
		for (const base of this.actorList) {
			if (base.id === actor.id || !this.isActorVisible(base.id)) continue;
			if (base.dragging) continue;
			if (this.wouldCreateStackCycle(actor.id, base.id)) continue;

			const baseCenter = base.x + base.displayWidth / 2;
			const stackHeight = this.stackHeightFor(base);
			const nearX = Math.abs(actorCenter - baseCenter) < 46;
			const aboveBase =
				actor.y <= base.y - 8 && actor.y >= base.y - stackHeight - 48;
			if (!nearX || !aboveBase) continue;

			actor.carrier = base.id;
			actor.vx = 0;
			actor.vy = 0;
			actor.x = baseCenter - actor.displayWidth / 2;
			actor.y = base.y - stackHeight;
			actor.state =
				actor.def.kindStyle === "humanoid" && this.musicPlaying
					? "listen"
					: "idle";
			actor.stateTimer = 4;
			actor.scaleX = 1.18;
			actor.scaleY = 0.84;
			base.scaleX = 1.16;
			base.scaleY = 0.86;
			this.showActorEmote(actor, "love", 2.2);
			this.say(actor.def.stackLine, actor.id);
			this.renderPositions();
			return true;
		}
		return false;
	}

	private handleTap(actor: PetActor) {
		this.idleSeconds = 0;
		const forms = actor.def.forms;
		if (forms) {
			if (actor.tapTimer) {
				this.clearPendingTap(actor);
				actor.formIndex = actor.formIndex === 0 ? 1 : 0;
				const form = forms[actor.formIndex];
				localStorage.setItem(getFormStorageKey(actor.id), form.id);
				this.updateActorForm(actor);
				if (!this.reduced.matches) {
					actor.scaleX = 1.14;
					actor.scaleY = 0.86;
				}
				this.showActorEmote(actor, "sparkle", 1.1);
				this.say(`变身！${form.label} ✦`, actor.id);
				this.drawHumanoid(actor);
				this.renderPositions();
			} else {
				actor.tapTimer = window.setTimeout(() => {
					actor.tapTimer = 0;
					this.showActorEmote(actor, "love", 1.4);
					this.sayActorLine(actor);
				}, DOUBLE_TAP_MS);
			}
			return;
		}

		if (this.overdrive) {
			this.overdrive = false;
			this.clickTimes = [];
			this.stage?.classList.remove("is-overdrive");
			for (const item of this.actorList) {
				item.emoteKind = "none";
				item.emoteTimer = 0;
			}
			actor.vy = -110;
			actor.state = "air";
			actor.scaleX = 0.9;
			actor.scaleY = 1.1;
			this.say("全息滤镜已收起，恢复日常巡航~", actor.id);
			return;
		}

		const now = performance.now();
		this.clickTimes = this.clickTimes.filter((t) => now - t < 1800);
		this.clickTimes.push(now);

		if (this.clickTimes.length >= 4) {
			this.clickTimes = [];
			this.overdrive = true;
			this.stage?.classList.add("is-overdrive");
			this.showActorEmote(actor, "sparkle", 2.6);
			for (const item of this.actorList) {
				if (!this.isActorVisible(item.id)) continue;
				item.vy = item.def.kindStyle === "humanoid" ? -180 : -150;
				item.state = "air";
			}
			this.say("★ PRISM OVERDRIVE · 全息支援全开！", actor.id);
			return;
		}

		if (this.clickTimes.length === 3) {
			this.showActorEmote(actor, "vein", 1.7);
			actor.vy = -140;
			actor.state = "air";
			this.say("喂！别一直戳我头顶啦 💢", actor.id);
			return;
		}

		this.showActorEmote(
			actor,
			this.clickTimes.length === 2 ? "shock" : "love",
			1.9,
		);
		actor.vy = -165;
		actor.state = "air";
		actor.scaleX = 0.84;
		actor.scaleY = 1.18;
		this.sayActorLine(actor);
	}

	private sayActorLine(actor: PetActor) {
		const pool = actor.def.lines;
		const line = pool[actor.lineIndex % pool.length];
		actor.lineIndex += 1;
		this.say(line, actor.id);
	}

	private clearPendingTap(actor: PetActor) {
		window.clearTimeout(actor.tapTimer);
		actor.tapTimer = 0;
	}

	private updateActorForm(actor: PetActor) {
		const { def, el } = actor;
		const form = def.forms?.[actor.formIndex];
		if (!form) return;
		el.dataset.form = form.id;
		el.title = `${form.label} · 连点两次变身`;
		el.setAttribute("aria-label", `${def.ariaLabel}（当前：${form.label}）`);
		el.style.setProperty(
			"--emote-top",
			`${def.emoteOffsetDesktop[1] + Math.round(def.desktopSize * form.emoteDrop)}px`,
		);
		el.style.setProperty(
			"--emote-mobile-top",
			`${def.emoteOffsetMobile[1] + Math.round(def.mobileSize * form.emoteDrop)}px`,
		);
	}

	private perform = () => {
		if (this.isResting()) return;
		this.idleSeconds = 0;

		for (const actor of this.actorList) {
			if (!this.isActorVisible(actor.id)) continue;
			if (actor.def.kindStyle === "humanoid") {
				this.showActorEmote(actor, "sparkle", 2.4);
				if (!actor.dragging) {
					actor.state = "hack";
					actor.vx = 0;
					actor.stateTimer = 4;
					actor.scaleX = 1.1;
					actor.scaleY = 0.92;
				}
			} else if (
				!actor.dragging &&
				actor.carrier === null &&
				actor.y >= -1
			) {
				actor.vy = -85;
				actor.state = "air";
			}
		}

		{
			const speaker = this.getPreferredSpeakerId();
			if (speaker) {
				this.say(
					speaker === "miku"
						? "代码信号捕获 ♪ 全息合成器伴奏启动！"
						: "代码信号已捕获 · 写入棱镜缓存！",
					speaker,
				);
			}
		}
		window.clearTimeout(this.hackBurstTimer);
		this.hackBurstTimer = window.setTimeout(() => {
			for (const actor of this.actorList) {
				if (actor.def.kindStyle === "humanoid" && actor.state === "hack") {
					actor.state = this.musicPlaying ? "listen" : "idle";
				}
			}
		}, 4000);
		this.ensureRunning();
	};

	cycleMode() {
		const modes = this.getModes();
		const index = modes.indexOf(this.activeMode);
		this.setMode(modes[(index + 1) % modes.length]);
	}

	setMusic(playing: boolean) {
		if (this.musicPlaying === playing) return;
		this.musicPlaying = playing;

		for (const actor of this.actorList) {
			if (actor.def.kindStyle !== "humanoid" || actor.dragging || actor.y < -2) continue;
			if (playing && actor.state !== "hack") {
				actor.state = "listen";
				actor.vx = 0;
			} else if (!playing && actor.state === "listen") {
				actor.state = "idle";
				actor.stateTimer = 2;
			}
		}

		if (playing) this.idleSeconds = 0;
		this.ensureRunning();
	}

	setMode(nextMode: string) {
		if (!this.getModes().includes(nextMode) || nextMode === this.activeMode) return;
		this.activeMode = nextMode;
		this.dataset.mode = nextMode;
		window.petDesktop.setMode(nextMode);
		localStorage.setItem(STORAGE_MODE_KEY, nextMode);
		localStorage.setItem(STORAGE_REST_KEY, nextMode === "off" ? "1" : "0");
		this.applyModeState();

		if (nextMode !== "off") {
			this.idleSeconds = 0;
			const announceTarget =
				nextMode === "all" ? this.getPreferredSpeakerId() : nextMode;
			const targetActor = announceTarget
				? this.actors.get(announceTarget)
				: undefined;
			if (targetActor) {
				targetActor.displayWidth =
					targetActor.canvas.clientWidth || targetActor.displayWidth;
				targetActor.displayHeight =
					targetActor.canvas.clientHeight || targetActor.displayHeight;
				targetActor.x = this.clampX(targetActor.x, targetActor.displayWidth);
				this.showActorEmote(
					targetActor,
					this.musicPlaying ? "music" : "love",
					1.8,
				);
				{
					const label =
						nextMode === "all" ? "全员出动" : `${targetActor.def.label} 支援`;
					this.say(
						this.musicPlaying ? `${label} · 继续一起听歌 ♪` : `${label}上线！`,
						targetActor.id,
					);
				}
			}
			this.drawAll();
			this.renderPositions();
		}
		this.syncPlayback();
	}

	private applyModeState() {
		const resting = this.isResting();
		this.classList.toggle("is-resting", resting);

		for (const actor of this.actorList) {
			const visible = this.isActorVisible(actor.id);
			actor.el.hidden = !visible;
			if (!visible) {
				this.clearPendingTap(actor);
				actor.dragging = false;
				actor.carrier = null;
			} else if (actor.carrier && !this.isActorVisible(actor.carrier)) {
				actor.carrier = null;
				actor.vy = -40;
				actor.state = "air";
			}
		}

		if (resting && this.hud) {
			this.hud.hidden = true;
		}
		this.positionLyricBubble();
	}

	private say(message: string, targetId: string) {
		if (!this.hud || !this.hudText || this.isResting()) return;
		if (!this.isActorVisible(targetId)) return;
		this.hudTargetId = targetId;
		this.hudText.textContent = message;
		this.hud.hidden = false;
		this.positionHud();
		window.clearTimeout(this.hudTimer);
		this.hudTimer = window.setTimeout(() => {
			if (this.hud) this.hud.hidden = true;
		}, 2800);
	}

	private clampX(x: number, width: number): number {
		const minX = 12;
		const maxX = Math.max(minX, window.innerWidth - width - 8);
		return Math.max(minX, Math.min(maxX, x));
	}

	private handleResize = () => {
		for (const actor of this.actorList) {
			if (!actor.el.hidden) {
				actor.displayWidth = actor.canvas.clientWidth || actor.displayWidth;
				actor.displayHeight = actor.canvas.clientHeight || actor.displayHeight;
			}
			actor.x = this.clampX(actor.x, actor.displayWidth);
		}
		this.renderPositions();
	};

	private syncPlayback = () => {
		if (document.hidden || !this.getFirstVisibleActorId()) {
			cancelAnimationFrame(this.rafId);
			this.rafId = 0;
			return;
		}
		this.ensureRunning();
	};

	private ensureRunning() {
		if (this.rafId || document.hidden || !this.getFirstVisibleActorId()) return;
		this.lastTs = performance.now();
		this.rafId = requestAnimationFrame(this.tick);
	}

	private tick = (now: number) => {
		this.rafId = 0;
		if (document.hidden || !this.getFirstVisibleActorId()) return;

		const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
		this.lastTs = now;
		this.idleSeconds += dt;
		this.emotePhase += dt * (this.musicPlaying ? 4.4 : 4);

		const isReduced = this.reduced.matches;
		// Render hover actors first, then humanoids so humanoid appears on top when stacked
		const ordered = [
			...this.actorList.filter((a) => a.def.kindStyle === "hover"),
			...this.actorList.filter((a) => a.def.kindStyle === "humanoid"),
		];

		for (const actor of ordered) {
			if (!this.isActorVisible(actor.id)) continue;

			if (actor.emoteTimer > 0) {
				actor.emoteTimer = Math.max(0, actor.emoteTimer - dt);
				if (actor.emoteTimer === 0) actor.emoteKind = "none";
			}

			const phaseRate =
				actor.state === "listen"
					? 4.4
					: actor.state === "hack"
						? 5.2
						: 3.8;
			actor.animPhase += dt * phaseRate;
			actor.scaleX += (1 - actor.scaleX) * Math.min(1, dt * 12);
			actor.scaleY += (1 - actor.scaleY) * Math.min(1, dt * 12);

			if (actor.dragging) {
				actor.dragSeconds += dt;
				if (actor.dragSeconds > 1.8 && actor.emoteKind !== "sweat") {
					this.showActorEmote(actor, "sweat", 1.8);
				}
				continue;
			}

			if (actor.carrier) {
				const base = this.actors.get(actor.carrier);
				if (base && this.isActorVisible(base.id)) {
					continue;
				}
				actor.carrier = null;
				actor.vy = -30;
			}

			if (actor.y < 0 || actor.vy < 0) {
				actor.vy += 680 * dt;
				actor.x = this.clampX(actor.x + actor.vx * dt, actor.displayWidth);
				actor.y += actor.vy * dt;
				actor.state = "air";

				if (actor.y >= 0) {
					const impactSpeed = Math.hypot(actor.vx, actor.vy);
					actor.y = 0;
					if (Math.abs(actor.vy) > 95) {
						actor.vy = -actor.vy * 0.34;
						actor.scaleX = 1.22;
						actor.scaleY = 0.8;
						if (impactSpeed > 230) {
							this.showActorEmote(actor, "dizzy", 2.0);
							this.say("呜哇——天旋地转 @_@", actor.id);
						}
					} else {
						actor.vy = 0;
						actor.vx = 0;
						actor.state =
							actor.def.kindStyle === "humanoid" && this.musicPlaying
								? "listen"
								: "idle";
						actor.stateTimer = 1.8;
						actor.scaleX = 1.15;
						actor.scaleY = 0.87;
					}
				}
				continue;
			}

			if (isReduced) {
				actor.vx = 0;
				actor.state =
					actor.def.kindStyle === "humanoid" && this.musicPlaying
						? "listen"
						: "idle";
				continue;
			}

			if (
				this.musicPlaying &&
				actor.def.kindStyle === "humanoid" &&
				actor.state !== "hack"
			) {
				actor.state = "listen";
				actor.vx = 0;
				continue;
			}

			if (
				this.idleSeconds > 28 &&
				actor.def.kindStyle === "humanoid" &&
				actor.state !== "hack"
			) {
				actor.state = "sleep";
				actor.vx = 0;
				continue;
			}

			actor.stateTimer -= dt;
			if (actor.state === "walk") {
				const nextX = actor.x + actor.vx * dt;
				const clamped = this.clampX(nextX, actor.displayWidth);
				if (clamped !== nextX) {
					actor.vx = -actor.vx;
					actor.facing = actor.vx >= 0 ? 1 : -1;
				}
				actor.x = clamped;
			}

			if (actor.stateTimer <= 0) {
				this.pickNextState(actor);
			}
		}

		// Second pass for stacked riders sorted by stack depth (supports multi-level stacks cleanly)
		const riders = this.actorList
			.filter(
				(actor) =>
					this.isActorVisible(actor.id) &&
					actor.carrier !== null &&
					!actor.dragging,
			)
			.sort((a, b) => this.stackDepth(a) - this.stackDepth(b));

		for (const actor of riders) {
			const base = actor.carrier ? this.actors.get(actor.carrier) : undefined;
			if (!base || !this.isActorVisible(base.id)) {
				actor.carrier = null;
				actor.vy = -30;
				continue;
			}
			actor.x = base.x + (base.displayWidth - actor.displayWidth) / 2;
			actor.y = base.y - this.stackHeightFor(base);
			actor.facing = base.facing;
			actor.state =
				actor.def.kindStyle === "humanoid" && this.musicPlaying
					? "listen"
					: "idle";
		}

		this.drawAll();
		this.renderPositions();
		this.rafId = requestAnimationFrame(this.tick);
	};

	private pickNextState(actor: PetActor) {
		const roll = Math.random();
		if (actor.def.kindStyle === "humanoid") {
			if (this.musicPlaying) {
				actor.state = "listen";
				actor.vx = 0;
				actor.stateTimer = 4;
				return;
			}
			if (roll < 0.45) {
				actor.state = "walk";
				const dir = Math.random() < 0.5 ? -1 : 1;
				actor.facing = dir;
				actor.vx = dir * (20 + Math.random() * 14);
				actor.stateTimer = 2.4 + Math.random() * 2.6;
				return;
			}
			if (roll < 0.78) {
				actor.state = "hack";
				actor.vx = 0;
				actor.stateTimer = 3.2 + Math.random() * 2.8;
				return;
			}
			actor.state = "idle";
			actor.vx = 0;
			actor.stateTimer = 2 + Math.random() * 2;
			return;
		}

		if (roll < 0.55) {
			actor.state = "walk";
			const dir = Math.random() < 0.5 ? -1 : 1;
			actor.facing = dir;
			actor.vx = dir * (15 + Math.random() * 12);
			actor.stateTimer = 2.8 + Math.random() * 2.8;
			return;
		}
		actor.state = "idle";
		actor.vx = 0;
		actor.stateTimer = 2.2 + Math.random() * 2.4;
	}

	private drawAll() {
		for (const actor of this.actorList) {
			if (!this.isActorVisible(actor.id)) continue;
			if (actor.def.kindStyle === "humanoid") {
				this.drawHumanoid(actor);
			} else {
				this.drawHover(actor);
			}
			this.drawEmote(actor);
		}
	}

	private drawHumanoid(actor: PetActor) {
		const { ctx, def, state, animPhase, facing, sheet } = actor;
		const frameSize = def.frameSize;
		if (!sheet) return;
		ctx.clearRect(0, 0, frameSize, frameSize);
		ctx.imageSmoothingEnabled = false;

		let frameIndex = 0;
		if (state === "listen") {
			frameIndex = Math.floor(animPhase) % 2 === 0 ? 6 : 7;
		} else if (state === "hack") {
			frameIndex = Math.floor(animPhase) % 2 === 0 ? 4 : 5;
		} else if (state === "sleep") {
			frameIndex = 8;
		} else if (state === "walk" || state === "air") {
			frameIndex = Math.floor(animPhase) % 2 === 0 ? 2 : 3;
		} else {
			frameIndex = Math.sin(animPhase * 1.4) > 0.4 ? 1 : 0;
		}

		ctx.save();
		if (facing === -1) {
			ctx.translate(frameSize, 0);
			ctx.scale(-1, 1);
		}
		ctx.drawImage(
			sheet,
			frameIndex * frameSize,
			actor.formIndex * frameSize,
			frameSize,
			frameSize,
			0,
			0,
			frameSize,
			frameSize,
		);
		ctx.restore();
	}

	private drawHover(actor: PetActor) {
		const { ctx, def, animPhase, state, sheet } = actor;
		const frameSize = def.frameSize;
		if (!sheet) return;
		ctx.clearRect(0, 0, frameSize, frameSize);
		ctx.imageSmoothingEnabled = false;

		const bob = state !== "air" && Math.sin(animPhase * 2) > 0 ? 1 : 0;
		const frameIndex = (this.musicPlaying ? 2 : 0) + bob;
		ctx.drawImage(
			sheet,
			frameIndex * frameSize,
			0,
			frameSize,
			frameSize,
			0,
			0,
			frameSize,
			frameSize,
		);
	}

	private resolveActiveEmote(actor: PetActor): EmoteKind {
		if (actor.emoteTimer > 0 && actor.emoteKind !== "none") {
			return actor.emoteKind;
		}
		if (actor.state === "sleep") return "sleep";
		if (actor.def.kindStyle === "humanoid" && this.musicPlaying) return "music";
		return "none";
	}

	private drawEmote(actor: PetActor) {
		const { emoteCanvas, emoteCtx } = actor;
		if (!emoteCanvas || !emoteCtx || !this.emoteSheet) return;
		const active = this.resolveActiveEmote(actor);
		if (active === "none") {
			if (actor.lastEmoteFrame !== -1) {
				emoteCtx.clearRect(0, 0, 16, 16);
				actor.lastEmoteFrame = -1;
			}
			emoteCanvas.style.transform = "";
			return;
		}

		let frameIndex = EMOTE_FRAMES[active];
		if (active === "music" && Math.floor(this.emotePhase) % 2 === 1) {
			frameIndex = 1;
		}

		if (frameIndex !== actor.lastEmoteFrame) {
			emoteCtx.clearRect(0, 0, 16, 16);
			emoteCtx.imageSmoothingEnabled = false;
			emoteCtx.drawImage(
				this.emoteSheet,
				frameIndex * 16,
				0,
				16,
				16,
				0,
				0,
				16,
				16,
			);
			actor.lastEmoteFrame = frameIndex;
		}

		if (this.reduced.matches) {
			emoteCanvas.style.transform = "";
			return;
		}

		let dx = 0;
		let dy = Math.round(Math.sin(this.emotePhase * 1.6) * 2);
		let rot = 0;
		if (active === "shock" || active === "vein") {
			dx = Math.round(Math.sin(this.emotePhase * 9) * 1.5);
			dy = -1;
		} else if (active === "dizzy") {
			rot = Math.round(Math.sin(this.emotePhase * 3.5) * 10);
			dy = -2;
		}
		emoteCanvas.style.transform = `translate(${dx}px, ${dy}px) rotate(${rot}deg)`;
	}

	private renderPositions() {
		for (const actor of this.actorList) {
			if (!this.isActorVisible(actor.id)) continue;
			const zIndex = actor.dragging ? 20 : 1 + this.stackDepth(actor);
			actor.el.style.zIndex = String(zIndex);
			actor.el.style.transform = `translate3d(${Math.round(actor.x)}px, ${Math.round(actor.y)}px, 0) scale(${actor.scaleX.toFixed(3)}, ${actor.scaleY.toFixed(3)})`;
		}
		this.positionHud();
		this.positionLyricBubble();
	}

	private positionHud() {
		if (!this.hud || this.hud.hidden) return;
		const actor = this.actors.get(this.hudTargetId);
		if (!actor || !this.isActorVisible(actor.id)) {
			this.hud.hidden = true;
			return;
		}
		const centerX = actor.x + actor.displayWidth / 2;
		const safeX = Math.max(120, Math.min(window.innerWidth - 120, centerX));
		const formDrop = actor.def.forms?.[actor.formIndex].emoteDrop ?? 0;
		const bottomOffset =
			Math.max(96, actor.displayHeight - actor.y + 18) -
			actor.displayHeight * formDrop;
		this.hud.style.left = `${Math.round(safeX)}px`;
		this.hud.style.bottom = `${Math.round(bottomOffset)}px`;
	}


	setLyrics(line: string, translation: string) {
		if (!this.lyricBubble || !this.lyricText || !this.lyricTranslation) return;
		if (this.lyricText.textContent !== line) this.lyricText.textContent = line;
		if (this.lyricTranslation.textContent !== translation) this.lyricTranslation.textContent = translation;
		this.lyricTranslation.hidden = !translation || translation === line;
		this.positionLyricBubble();
	}

	private positionLyricBubble() {
		const bubble = this.lyricBubble;
		if (!bubble) return;
		const id = this.lyricText?.textContent && this.getPreferredSpeakerId();
		const actor = id ? this.actors.get(id) : undefined;
		const hidden = !actor;
		if (bubble.hidden !== hidden) bubble.hidden = hidden;
		if (!actor) return;

		const gutter = 12;
		const width = bubble.offsetWidth;
		const halfHeight = bubble.offsetHeight / 2;
		const actorRight = actor.x + actor.displayWidth;
		const rightRoom = window.innerWidth - actorRight;
		const leftRoom = actor.x;
		const placeLeft = leftRoom >= width + gutter || leftRoom > rightRoom;
		const x = placeLeft ? actor.x - width - gutter : actorRight + gutter;
		const formDrop = actor.def.forms?.[actor.formIndex].emoteDrop ?? 0;
		const y = window.innerHeight - 10 + actor.y - actor.displayHeight * (0.55 - formDrop);
		bubble.dataset.side = placeLeft ? "left" : "right";
		bubble.style.left = `${Math.max(gutter, Math.min(window.innerWidth - width - gutter, x))}px`;
		bubble.style.top = `${Math.max(gutter + halfHeight, Math.min(window.innerHeight - 45 - halfHeight, y))}px`;
	}
}
