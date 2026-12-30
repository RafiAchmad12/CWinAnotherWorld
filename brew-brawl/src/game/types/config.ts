export type CardCategory = 'ATTACK' | 'DEFEND' | 'UTILITY';

export type CardEffectType =
    | 'DAMAGE'
    | 'BLOCK'
    | 'HEAL'
    | 'BUFF_NEXT_ATTACK_MULTIPLIER'
    | 'DRAW';

export interface CardEffect {
    type: CardEffectType;
    value: number;
}

export interface CardDef {
    id: string;
    name: string;
    category: CardCategory;
    cost: number;
    iconKey: string;
    shortLabel: string;
    description: string;
    sfxKey?: string;
    /** Optional VFX sheet key played on the target instead of the default for its effect. */
    vfxKey?: string;
    /** Card-sheet cell for this card. Unset uses the cell of its category. */
    frameIndex?: number;
    effects: CardEffect[];
}

export type EnemyIntentType = 'ATTACK' | 'HEAVY_ATTACK' | 'BLOCK';

type EnemyIntentPattern = 'SEQUENTIAL' | 'RANDOM';

export interface EnemyIntent {
    type: EnemyIntentType;
    value: number;
    iconKey: string;
    label: string;
}

export interface EnemyDef {
    id: string;
    name: string;
    title: string;
    maxHp: number;
    spriteKey: string;
    dropItemId: string;
    dropItemName: string;
    /** Optional texture for the dropped ingredient; falls back to the enemy sprite. */
    dropIconKey?: string;
    attackSfxKey?: string;
    blockSfxKey?: string;
    intentPattern: EnemyIntentPattern;
    intentLoop: EnemyIntent[];
}

export interface LevelWave {
    enemyId: string;
    hpMultiplier: number;
    damageBonus: number;
    healHeroPercent: number;
}

export type UnlockRuleType = 'NONE' | 'PREVIOUS_TASK' | 'TASKS_COMPLETED';

export interface UnlockRule {
    type: UnlockRuleType;
    requiredTaskIds?: string[];
    minCompletedCount?: number;
}

export type StageAmbientFxType = 'fireflies' | 'dust' | 'breeze' | 'embers' | 'steam' | 'none';

export interface StageOverride {
    bgKey?: string;
    ambientFx?: StageAmbientFxType;
    bgmKey?: string;
    bgStageTop?: string;
    bgStageBottom?: string;
    bgFloor?: string;
}

export interface LevelModifiers {
    energyPerTurnDelta: number;
    heroMaxHpDelta: number;
}

export interface TaskDef {
    id: string;
    levelNumber: number;
    menuName: string;
    menuIconKey: string;
    enemyId: string;
    waves: LevelWave[];
    difficulty: number;
    flavorText: string;
    rewardPoints: number;
    receiptNote: string;
    unlockRule: UnlockRule;
    stageOverride?: StageOverride;
    modifiers: LevelModifiers;
    /** Map art for this level only. Unset pieces use `ui.stageMap.assets`. */
    mapOverride?: Partial<StageMapAssets>;
}

export interface HeroDef {
    id: string;
    name: string;
    role: string;
    maxHp: number;
    spriteKey: string;
    portraitKey?: string;
    weaponName: string;
    startingDeck: string[];
}

export interface ReceiptRankDef {
    maxTurns: number;
    title: string;
    comment: string;
}

export interface DefeatRankDef {
    title: string;
    comment: string;
}

export interface NineSliceMargins {
    left: number;
    right: number;
    top: number;
    bottom: number;
}

export interface UiComponentStates {
    idleTint: string;
    hoverTint: string;
    pressedTint: string;
    pressedScale: number;
    idleScale: number;
    hoverScale: number;
    disabledAlpha: number;
}

export interface UiComponentConfig {
    textureKey: string;
    nineSlice: NineSliceMargins;
    textColor: string;
    strokeColor: string;
    strokeThickness: number;
    readyBgTint?: string;
    fontSize: number;
    states: UiComponentStates;
}

export interface UiIconsMap {
    energy: string;
    energyEmpty: string;
    shield: string;
    buff: string;
    soundOn: string;
    soundOff: string;
    back: string;
    /** Button that installs the game on the home screen. */
    install: string;
    starFilled: string;
    starEmpty: string;
    difficultyFilled: string;
    difficultyEmpty: string;
    check: string;
    intentAttack: string;
    intentHeavy: string;
    intentBlock: string;
}

/** Combat VFX sheet keys. An empty key (or a missing file) uses the procedural effect. */
export interface UiVfxMap {
    slash: string;
    impact: string;
    steam: string;
    shield: string;
    heal: string;
    buff: string;
    /** Ground-shaking burst for heavy blows. */
    heavy: string;
    /** Energy gathering around an attacker during a wind-up. */
    charge: string;
}

/** Texture keys for the stair map. Missing textures fall back to the ticket list. */
export interface StageMapAssets {
    door: string;
    floor: string;
    stairs: string;
    lampOn: string;
    lampOff: string;
}

export interface MapPoint {
    x: number;
    y: number;
}

/** Where things sit on one floor, in texels of the floor art with the door on the left. Odd floors are mirrored. */
export interface StageMapGeometry {
    /** Logical pixels per texel. */
    texelScale: number;
    /** Width of a floor in texels. */
    width: number;
    /** Vertical distance between two floors. */
    pitch: number;
    door: MapPoint;
    stairs: MapPoint;
    /** One lamp per difficulty step. */
    lamps: MapPoint[];
    landing: MapPoint;
    doorstep: MapPoint;
    stairTop: MapPoint;
    label: MapPoint;
    heroScale: number;
    headerHeight: number;
    panelHeight: number;
    enterZoom: number;
    /** Darkens the backdrop with depth, 0 (off) to 1. */
    depthDarken: number;
}

export interface StageMapConfig {
    assets: StageMapAssets;
    geometry: StageMapGeometry;
}

/** Moves, resizes or removes one component listed in config/componentSlots.ts. */
export interface ComponentSlotConfig {
    visible: boolean;
    x: number;
    y: number;
    scale: number;
}

export interface DecorationDef {
    id: string;
    scene: 'title' | 'board' | 'battle' | 'result';
    kind: 'image' | 'text';
    textureKey: string;
    text: string;
    x: number;
    y: number;
    scale: number;
    angle: number;
    alpha: number;
    depth: number;
    fontSize: number;
    color: string;
    tint: string;
}

/** One moment of the loading story. */
export interface LoadingBeatConfig {
    /** Animation of the story sheet to play. */
    clip: string;
    /** Empty keeps the previous line on screen. */
    caption: string;
    sfx: string;
    ms: number;
}

/** What plays while the game loads. The last beat waits until loading is done. */
export interface LoadingStoryConfig {
    enabled: boolean;
    sheetKey: string;
    backdropKey: string;
    propKeys: string[];
    /** Picture under the hero's feet in the last beat; empty for none. */
    groundKey: string;
    skippable: boolean;
    skipHint: string;
    beats: LoadingBeatConfig[];
}

/** Backdrop, crest and music of each screen. */
export interface SceneAssetsConfig {
    titleBg: string;
    titleLogo: string;
    titleBgm: string;
    boardBg: string;
    boardBgm: string;
    battleBg: string;
    battleBgm: string;
    resultBgm: string;
}

export type TutorialVisual = 'order' | 'cards' | 'intents' | 'serve';

export type HostActionPlacement = 'title' | 'result' | 'both';

/** Buttons that only notify the host platform; the game never acts on them itself. */
export interface HostActionDef {
    id: string;
    label: string;
    placement: HostActionPlacement;
}

export interface HostActionsConfig {
    enabled: boolean;
    items: HostActionDef[];
}

export interface CardSheetConfig {
    enabled: boolean;
    /** True when the sheet art already contains the art window and value plate. */
    bakedLayout: boolean;
    textureKey: string;
    cellWidth: number;
    cellHeight: number;
    cols: number;
    rows: number;
    categoryFrames: {
        ATTACK: number;
        DEFEND: number;
        UTILITY: number;
        BUFF: number;
    };
}

export interface UiComponentsMap {
    primaryButton: UiComponentConfig;
    secondaryButton: UiComponentConfig;
    endTurnButton: UiComponentConfig;
    hudButton: UiComponentConfig;
    panel: UiComponentConfig;
    cardFrame: UiComponentConfig;
    cardSheet: CardSheetConfig;
    receiptPaper: UiComponentConfig;
}

export interface MicroGuideStep {
    step: string;
    label: string;
}

export interface ReceiptLabels {
    menu: string;
    monster: string;
    waves: string;
    turns: string;
    turnUnit: string;
    hpLeft: string;
    score: string;
    scoreUnit: string;
    note: string;
    scoreBase: string;
    scoreHp: string;
    scoreBlock: string;
    scoreTurns: string;
}

export interface UiCopy {
    tagline: string;
    startButton: string;
    tutorialButton: string;
    microGuide: MicroGuideStep[];
    taskBoardTitle: string;
    taskBoardHint: string;
    taskProgressFormat: string;
    /** Name under a door on the stair map: {level}, {name}. */
    floorLabelFormat: string;
    taskEnemyFormat: string;
    taskHpFormat: string;
    taskWaveFormat: string;
    taskCtaPlay: string;
    taskCtaDone: string;
    taskCtaReplay: string;
    taskCtaLocked: string;
    taskNextLabel: string;
    featuredLabel: string;
    brewingLabel: string;
    servedLabel: string;
    skipHint: string;
    newRecordLabel: string;
    bestScoreFormat: string;
    defeatTip: string;
    backToTitleButton: string;
    soundOnLabel: string;
    soundOffLabel: string;
    installTitle: string;
    installBody: string;
    battleTargetFormat: string;
    turnFormat: string;
    turnOwnerPlayer: string;
    turnOwnerEnemy: string;
    enemyTurnLockLabel: string;
    waveFormat: string;
    hpPrefix: string;
    energyLabel: string;
    energyValueFormat: string;
    buffActiveBadge: string;
    endTurnButton: string;
    endTurnConfirmLabel: string;
    turnBannerPlayer: string;
    turnBannerEnemy: string;
    waveClearBanner: string;
    helperDefault: string;
    helperNoEnergy: string;
    helperEnemyAttack: string;
    helperEnemyDefend: string;
    helperEnemyAct: string;
    helperCardInspect: string;
    helperCardInspectFormat: string;
    coachTurn1CardHint: string;
    coachTurn1EndHint: string;
    dragPlayHint: string;
    dragHoldHint: string;
    previewBlockedAll: string;
    previewShieldBreakHp: string;
    exitConfirmTitle: string;
    exitConfirmBody: string;
    exitConfirmYes: string;
    exitConfirmNo: string;
    deckPileLabel: string;
    discardPileLabel: string;
    portalInviteQuote: string;
    portalTapHint: string;
    deckModalTitle: string;
    discardModalTitle: string;
    emptyPileText: string;
    floatCritFormat: string;
    floatDamageFormat: string;
    floatBlockFormat: string;
    floatHealFormat: string;
    floatBlockedText: string;
    cardBoostedDamageFormat: string;
    payoffDropFormat: string;
    victoryTitle: string;
    defeatTitle: string;
    receiptHeader: string;
    receiptFooter: string;
    receiptStampVictory: string;
    receiptStampDefeat: string;
    receiptLabels: ReceiptLabels;
    nextTaskButton: string;
    nextOrderDirectButton: string;
    retryButton: string;
    backToBoardButton: string;
    intentTooltips: Record<EnemyIntentType, string>;
    intentShortTags: Record<EnemyIntentType, string>;
    tutorialUi: {
        headerTitle: string;
        prevButton: string;
        nextButton: string;
        doneButton: string;
        tipPrefix: string;
        visualLabels: {
            attack: string;
            block: string;
            heal: string;
            buff: string;
            intentAttack: string;
            intentHeavy: string;
            intentBlock: string;
        };
        slides: Array<{
            title: string;
            body: string;
            tip: string;
            /** Picture above the text. */
            visual: TutorialVisual;
        }>;
    };
}

export interface TitleMascotConfig {
    enabled: boolean;
    interactive: boolean;
    assetMode: 'auto' | 'portrait' | 'spritesheet';
    spriteKeyOverride: string;
    showAura: boolean;
    auraColor: string;
    idleBobPx: number;
    idleBobMs: number;
    tapBounceScale: number;
    autoCollapseMs: number;
    tapSfxKey: string;
    idleHintText: string;
    quotes: string[];
}

export interface UiLayoutConfig {
    title: {
        showPortalRing: boolean;
        showMicroGuide: boolean;
        showGuideAsIcon: boolean;
        sparkleCount: number;
        portalSheetKey: string;
        portalFrameWidth: number;
        portalFrameHeight: number;
        portalFrameCount: number;
        portalGlowColor: string;
        showPortalHint: boolean;
        showFeaturedMenu: boolean;
        mascot: TitleMascotConfig;
    };
    orderBoard: {
        enableOrderBoard: boolean;
        showDifficultyStars: boolean;
        showEnemyPreview: boolean;
        showRewardPoints: boolean;
        minimalTickets: boolean;
        featureNextTicket: boolean;
        /** 'stairs' shows every task as a door on a staircase, 'list' keeps the ticket list. */
        view: 'list' | 'stairs';
    };
    battle: {
        hudHeightRatio: number;
        stageHeightRatio: number;
        stripHeightRatio: number;
        handHeightRatio: number;
        handMode: 'fan' | 'grid';
        handColumns: number;
        fanCardScale: number;
        fanSpacingPx: number;
        fanArchDropPx: number;
        fanAngleStep: number;
        fanInspectLiftPx: number;
        fanInspectScale: number;
        showHelperStrip: boolean;
        showTurnPill: boolean;
        showCoachBanner: boolean;
        showPileButtons: boolean;
        simpleCardFaces: boolean;
        cardPlayMode: 'instant' | 'inspect';
        autoEndTurn: boolean;
        autoEndTurnDelayMs: number;
        heroScale: number;
        enemyScale: number;
        heroX: number;
        enemyX: number;
        showCardNames: boolean;
        showEndTurnButton: boolean;
        cardHoldMs: number;
    };
    result: {
        payoffMs: number;
        showScoreBreakdown: boolean;
    };
}

export interface ThemePalette {
    primary: string;
    primaryDark: string;
    secondary: string;
    accent: string;
    bgDark: string;
    bgStage: string;
    bgStageTop: string;
    bgStageBottom: string;
    bgFloor: string;
    panelBg: string;
    panelBorder: string;
    ink: string;
    textPrimary: string;
    textMuted: string;
    textLight: string;
    cardAttack: string;
    cardDefend: string;
    cardUtility: string;
    cardBuff: string;
    hpBar: string;
    hpBarHero: string;
    hpBarEnemy: string;
    shieldBar: string;
    energyOrb: string;
    success: string;
    danger: string;
    receiptBg: string;
    ticketDoneTint: string;
    ticketLockedTint: string;
}

export interface ThemeTypography {
    fontFamily: string;
    fontUrl: string;
    bodyFontFamily: string;
    bodyFontUrl: string;
    fallbackFont: string;
}

export interface SpritesheetAnimConfig {
    start: number;
    end: number;
    frameRate: number;
    repeat: number;
    /** Zero-based frame inside the clip where a hit lands; syncs damage to the art. */
    hitFrame?: number;
}

export interface SpritesheetAssetConfig {
    url: string;
    frameWidth: number;
    frameHeight: number;
    /** Places of the frames in a picture without empty margins; written by `npm run assets`. */
    packed?: string;
    /** Logical pixels per source pixel. When set, units keep native proportions. */
    displayScale?: number;
    /** Ground line of the frame, 0 (top) to 1 (bottom). */
    anchorY?: number;
    animations?: Record<string, SpritesheetAnimConfig>;
}

export interface PixelFallbacksConfig {
    customPalette?: Record<string, string>;
    sprites?: Record<string, string[]>;
}

export interface AssetsConfig {
    images: Record<string, string>;
    spritesheets: Record<string, SpritesheetAssetConfig>;
    audio: Record<string, string>;
    music: Record<string, MusicTrackConfig>;
    pixelFallbacks?: PixelFallbacksConfig;
}

/** One tune, built from files that loop together. */
export interface MusicTrackConfig {
    /** Background keys of the places where this tune plays. */
    places: string[];
    gain: number;
    /** Seconds into the file where the loop begins, and its length (0 = whole file). */
    loopStart: number;
    loopSec: number;
    /** Lowest first; `heat` is the point (0 to 1) at which the layer is fully in. */
    layers: Array<{ url: string; heat: number }>;
}

/** How the fight turns up the music. All values add up to a heat of 0 to 1. */
export interface MusicHeatConfig {
    enabled: boolean;
    base: number;
    perDifficulty: number;
    depth: number;
    lastWave: number;
    danger: number;
    dangerHpRatio: number;
}

export interface AudioSettingsConfig {
    enabledByDefault: boolean;
    bgmEnabled: boolean;
    bgmVolume: number;
    sfxVolume: number;
    synthFallbackPreset: string;
    heat: MusicHeatConfig;
}

export interface ScoringRules {
    useTaskRewardAsBase: boolean;
    fallbackBaseScore: number;
    hpBonusPerPoint: number;
    turnPenaltyPerTurn: number;
    blockBonusPerPoint: number;
    minScore: number;
}

export interface JuiceRules {
    hitStopMs: number;
    cameraShakeIntensity: number;
    cameraShakeDurationMs: number;
    knockbackPx: number;
    cardPlayAnimMs: number;
    enemyTurnDelayMs: number;
    hitFlashColor: string;
    hapticsEnabled: boolean;
    /** Wind-up, camera push-in and slow landing for heavy blows. Presentation only. */
    heavyCinematic: boolean;
    /** Player damage (before shields) from which a blow counts as heavy. */
    heavyDamageThreshold: number;
    windupZoom: number;
    impactZoom: number;
    heavyHitStopMs: number;
    heavyWindupMs: number;
    heavyLungeMs: number;
    /** Lunge and shake of a heavy blow relative to a normal one. */
    heavyLungeScale: number;
    heavyShakeScale: number;
    /** How dark the room gets during the wind-up, 0 to 1. */
    heavyDim: number;
    /** Extra hold on the blow that ends a fight. */
    finishingHoldScale: number;
}

export interface RulesConfig {
    maxEnergyPerTurn: number;
    handSize: number;
    maxHandSize: number;
    resetBlockEachTurn: boolean;
    resetEnemyBlockEachTurn: boolean;
    discardRemainingHandOnEndTurn: boolean;
    scoring: ScoringRules;
    juice: JuiceRules;
}

export interface MetaConfig {
    configId: string;
    version: string;
    locale: string;
    brandName: string;
    brandTag: string;
    gameTitle: string;
    subtitle: string;
    showDemoBar: boolean;
    saveProgress: boolean;
}

export interface RenderConfig {
    style: string;
    pixelArt: boolean;
    smoothPixelArt: boolean;
    roundPixels: boolean;
    logicalWidth: number;
    logicalHeight: number;
    /** Hide the browser bars on the first tap of a phone player. */
    autoFullscreen: boolean;
    /** Frames drawn per second while a screen rests; 0 always draws every frame. */
    idleFps: number;
    backgroundColor: string;
}

export interface GameConfig {
    schemaVersion: string;
    meta: MetaConfig;
    render: RenderConfig;
    theme: {
        palette: ThemePalette;
        typography: ThemeTypography;
    };
    assets: AssetsConfig;
    audioSettings: AudioSettingsConfig;
    ui: {
        components: UiComponentsMap;
        icons: UiIconsMap;
        layout: UiLayoutConfig;
        vfx: UiVfxMap;
        stageMap: StageMapConfig;
        slots: Record<string, ComponentSlotConfig>;
        decorations: DecorationDef[];
        sceneAssets: SceneAssetsConfig;
        loadingStory: LoadingStoryConfig;
        hostActions: HostActionsConfig;
        copy: UiCopy;
    };
    rules: RulesConfig;
    hero: HeroDef;
    cards: CardDef[];
    enemies: EnemyDef[];
    tasks: TaskDef[];
    receiptRanks: ReceiptRankDef[];
    defeatRank: DefeatRankDef;
}

export interface PresetDescriptor {
    key: string;
    label: string;
}

export interface ResolvedConfigBundle {
    isMaster: boolean;
    activePresetKey: string;
    presets: PresetDescriptor[];
    activeConfig: GameConfig;
    rawSource: unknown;
}
