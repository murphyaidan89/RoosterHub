import type * as T from "./types";

/**
 * Every table in the hub, its columns and their Postgres types. This one list
 * drives the SQL migration (scripts/gen-schema.ts), the Supabase row mapping
 * (snake_case ↔ camelCase, money ↔ cents + currency) and the seed SQL, so the
 * database and the app can't drift apart.
 *
 * Column types: text, int, float, bool, date, timestamptz, json, text[],
 * date[], money (→ <name>_cents bigint + <name>_currency text), user
 * (→ uuid referencing profiles), ref:<table> (→ text referencing that table).
 * A trailing "?" means nullable.
 */
export type ColumnType = string;

export type TableDef = {
  /** Shown in the activity log and search. */
  label: string;
  columns: Record<string, ColumnType>;
  /** The column used as a record's title in search, drawers and links. */
  titleField: string;
};

const def = (label: string, titleField: string, columns: Record<string, ColumnType>): TableDef => ({
  label,
  titleField,
  columns,
});

export const REGISTRY = {
  profiles: def("Person", "fullName", {
    role: "app_role",
    fullName: "text",
    email: "text",
    title: "text?",
    team: "text?",
    phone: "text?",
    clientId: "ref:clients?",
    company: "text?",
    active: "bool",
    accessExpiresAt: "date?",
    weeklyHours: "float",
    twoFactor: "bool",
    lastSignIn: "timestamptz?",
  }),
  staffRates: def("Staff rate", "userId", { userId: "user", dayRate: "money" }),
  clients: def("Client", "name", {
    name: "text",
    kind: "text",
    brands: "text[]",
    billingAddress: "text",
    paymentTermsDays: "int",
    currency: "text",
    accountingId: "text?",
    ownerId: "user?",
    website: "text?",
    brandKit: "json?",
    seasonMonth: "int?",
  }),
  contacts: def("Contact", "name", {
    name: "text",
    clientId: "ref:clients?",
    company: "text",
    jobTitle: "text?",
    email: "text?",
    phone: "text?",
    kind: "text",
  }),
  leads: def("Lead", "name", {
    name: "text",
    clientId: "ref:clients?",
    company: "text",
    stage: "text",
    value: "money",
    probability: "int",
    source: "text",
    expectedStart: "date?",
    ownerId: "user?",
    template: "text?",
    tier: "text?",
    brief: "text?",
    projectId: "ref:projects?",
  }),
  estimates: def("Estimate", "title", {
    number: "text",
    leadId: "ref:leads?",
    projectId: "ref:projects?",
    clientId: "ref:clients",
    title: "text",
    version: "int",
    status: "text",
    currency: "text",
    markupPct: "float",
    vatRatePct: "float",
    shootDates: "date[]",
    subtotal: "money",
    total: "money",
    summaryLines: "json",
    validUntil: "date?",
    sentOn: "date?",
    approvedOn: "date?",
    capacity: "text?",
  }),
  estimateLines: def("Estimate line", "description", {
    estimateId: "ref:estimates",
    rateCardId: "ref:rateCard?",
    category: "text",
    description: "text",
    quantity: "float",
    unit: "text",
    unitCost: "money",
    unitSell: "money",
    actualQuantity: "float?",
  }),
  rateCard: def("Rate card item", "item", {
    item: "text",
    category: "text",
    unit: "text",
    cost: "money",
    sell: "money",
    active: "bool",
  }),
  packages: def("Package", "name", {
    template: "text",
    tier: "text",
    name: "text",
    positioning: "text",
    shootDays: "int",
    crewRoles: "text[]",
    deliverables: "json",
    formats: "text[]",
    reviewRounds: "int",
    turnaroundDays: "int",
    extras: "text[]",
  }),
  packagePrices: def("Package price", "packageId", { packageId: "ref:packages", price: "money" }),
  caseStudies: def("Case study", "title", {
    projectId: "ref:projects",
    title: "text",
    summary: "text",
    results: "text",
    status: "text",
    publishedUrl: "text?",
  }),
  pitches: def("Pitch", "prospect", {
    prospect: "text",
    kind: "text",
    due: "date",
    status: "text",
    deckUrl: "text?",
    leadId: "ref:leads?",
  }),
  projects: def("Project", "name", {
    name: "text",
    /** M26-1234: unique, given when the project is made (DB trigger / memory store), never changed. */
    code: "text?",
    clientId: "ref:clients",
    template: "text",
    tier: "text?",
    producerId: "user?",
    stage: "text",
    health: "text?",
    startDate: "date",
    endDate: "date",
    nextMilestone: "text",
    locationId: "ref:locations?",
    summary: "text?",
    driveUrl: "text?",
    frameioUrl: "text?",
    mondayId: "text?",
    reviewRounds: "int",
    rainLimitPct: "int",
    windLimitMph: "int",
    /** Set when Leadership archives the project: out of lists and portals, kept for history. */
    archivedAt: "timestamptz?",
  }),
  projectFinancials: def("Project financials", "projectId", {
    projectId: "ref:projects",
    budget: "money",
    actualCost: "money",
    forecastCost: "money",
    feePct: "float?",
    insurancePct: "float?",
  }),
  budgetLines: def("Budget line", "description", {
    projectId: "ref:projects",
    category: "text",
    description: "text",
    estimate: "money",
    actual: "money",
    sortOrder: "int?",
    units: "float?",
    unitLabel: "text?",
    time: "float?",
    timeLabel: "text?",
    rate: "money?",
    notes: "text?",
    /** Every cost for this line is in: the forecast uses the actual from here on. */
    final: "bool?",
  }),
  tasks: def("Task", "title", {
    title: "text",
    projectId: "ref:projects",
    phase: "text",
    assigneeId: "user?",
    start: "date?",
    due: "date?",
    status: "text",
    priority: "text",
    parentId: "ref:tasks?",
    dependsOn: "ref:tasks?",
    notes: "text?",
    lastConfirmedAt: "timestamptz?",
    snoozedUntil: "date?",
    mondayId: "text?",
  }),
  checkIns: def("Check-in", "kind", {
    userId: "user",
    kind: "text",
    weekOf: "date",
    status: "text",
    snoozedUntil: "timestamptz?",
    completedAt: "timestamptz?",
    tasksReviewed: "int",
    tasksChanged: "int",
  }),
  briefs: def("Brief", "title", {
    projectId: "ref:projects?",
    clientId: "ref:clients?",
    title: "text",
    objective: "text",
    keyMessages: "text",
    audience: "text",
    mustHaves: "text",
    references: "text[]",
    toneWords: "text[]",
    platforms: "text[]",
    budgetRange: "text?",
    submittedBy: "user?",
    status: "text",
  }),
  decks: def("Deck", "projectId", {
    projectId: "ref:projects",
    version: "int",
    status: "text",
    shareLink: "text?",
    clientApprovedOn: "date?",
    lockedBy: "user?",
  }),
  deckSections: def("Deck section", "title", {
    deckId: "ref:decks",
    projectId: "ref:projects",
    stage: "text",
    kind: "text",
    title: "text",
    position: "int",
    content: "text",
    source: "text",
    ownerId: "user?",
    status: "text",
    clientVisible: "bool",
    crewVisible: "bool",
    internalOnly: "bool",
  }),
  shots: def("Shot", "description", {
    projectId: "ref:projects",
    shootDayId: "ref:shootDays?",
    deliverableId: "ref:deliverables?",
    number: "int",
    description: "text",
    aspects: "text[]",
    place: "text",
    timeOfDay: "text",
    done: "bool",
  }),
  locations: def("Location", "name", {
    name: "text",
    kind: "text",
    address: "text",
    lat: "float",
    lng: "float",
    contactName: "text?",
    contactPhone: "text?",
    parking: "text?",
    reportTo: "text?",
    rules: "text?",
    permitNeeded: "bool",
    what3words: "text?",
    nearestAe: "text?",
    notes: "text?",
  }),
  shootDays: def("Shoot day", "location", {
    projectId: "ref:projects",
    date: "date",
    backupDate: "date?",
    location: "text",
    locationId: "ref:locations?",
    dayNumber: "int",
    callTime: "text",
    firstShot: "text?",
    lunch: "text?",
    wrapTime: "text?",
    outdoor: "bool",
    weatherRisk: "text",
    callSheet: "text",
    status: "text",
    runningOrder: "json",
    notes: "text?",
  }),
  weatherChecks: def("Weather check", "summary", {
    shootDayId: "ref:shootDays",
    checkedAt: "timestamptz",
    window: "text",
    summary: "text",
    rainPct: "int",
    windMph: "int",
    breached: "bool",
    recommendation: "text",
    action: "text",
  }),
  callSheets: def("Call sheet", "version", {
    shootDayId: "ref:shootDays",
    projectId: "ref:projects",
    version: "int",
    status: "text",
    sentAt: "timestamptz?",
    recipients: "int",
    notes: "text?",
  }),
  callSheetConfirmations: def("Call sheet confirmation", "name", {
    callSheetId: "ref:callSheets",
    crewId: "ref:crew?",
    name: "text",
    openedAt: "timestamptz?",
    confirmedAt: "timestamptz?",
  }),
  offloadLogs: def("Offload log", "card", {
    shootDayId: "ref:shootDays",
    card: "text",
    camera: "text",
    drives: "text[]",
    verifiedCopies: "int",
    checksumVerified: "bool",
    byName: "text",
    at: "timestamptz",
    cleared: "bool",
  }),
  incidents: def("Incident", "description", {
    shootDayId: "ref:shootDays",
    kind: "text",
    description: "text",
    peopleInvolved: "text?",
    followUp: "text?",
    closed: "bool",
    reportedBy: "text",
  }),
  equipment: def("Kit", "name", {
    name: "text",
    category: "text",
    owned: "bool",
    serial: "text?",
    status: "text",
  }),
  kitBookings: def("Kit booking", "equipmentId", {
    equipmentId: "ref:equipment",
    shootDayId: "ref:shootDays",
    projectId: "ref:projects",
    broughtBy: "text?",
  }),
  crew: def("Crew member", "name", {
    userId: "user?",
    name: "text",
    role: "text",
    roles: "text[]",
    baseTown: "text",
    lat: "float",
    lng: "float",
    travelRadiusMiles: "int",
    email: "text?",
    phone: "text?",
    kit: "text[]",
    showreelUrl: "text?",
    rating: "float?",
    docsStatus: "text",
    experience: "text[]",
    source: "text",
    gdprConsent: "bool",
    accessExpires: "date?",
  }),
  crewRates: def("Crew rate", "crewId", { crewId: "ref:crew", dayRate: "money" }),
  crewAvailability: def("Availability", "date", {
    crewId: "ref:crew",
    date: "date",
    status: "text",
    note: "text?",
  }),
  crewBookings: def("Crew booking", "role", {
    crewId: "ref:crew",
    shootDayId: "ref:shootDays",
    projectId: "ref:projects",
    role: "text",
    status: "text",
    holdExpires: "date?",
    backup: "bool",
  }),
  crewSearches: def("Crew search", "centreName", {
    projectId: "ref:projects?",
    centreName: "text",
    lat: "float",
    lng: "float",
    radiusMiles: "int",
    roles: "text[]",
    dates: "date[]",
    runBy: "user?",
    status: "text",
    summary: "text?",
    agentRunId: "ref:agentRuns?",
  }),
  crewSearchResults: def("Crew search result", "name", {
    searchId: "ref:crewSearches",
    crewId: "ref:crew?",
    name: "text",
    role: "text",
    baseTown: "text",
    distanceMiles: "float",
    inDatabase: "bool",
    availability: "text",
    email: "text?",
    phone: "text?",
    portfolioUrl: "text?",
    experience: "text",
    workedWithUs: "bool",
    sourceUrl: "text",
    rank: "int",
    note: "text?",
    flags: "text[]",
    action: "text",
  }),
  suppliers: def("Supplier", "name", {
    name: "text",
    kind: "text",
    contactName: "text?",
    email: "text?",
    phone: "text?",
    town: "text",
    notes: "text?",
  }),
  deliverables: def("Deliverable", "title", {
    projectId: "ref:projects",
    title: "text",
    platform: "text",
    aspect: "text",
    durationSec: "int",
    captions: "bool",
    version: "int",
    due: "date",
    status: "text",
    editStage: "text",
    editorId: "user?",
    reviewRound: "int?",
    reviewSentOn: "date?",
    internalApprovedBy: "user?",
    qcPassed: "bool",
    aiAssisted: "bool",
    fileUrl: "text?",
  }),
  reviewRounds: def("Review round", "round", {
    deliverableId: "ref:deliverables",
    projectId: "ref:projects",
    round: "int",
    frameioUrl: "text",
    frameioId: "text",
    status: "text",
    sentOn: "date?",
    internalSignedOffBy: "user?",
    decidedBy: "text?",
    decidedOn: "date?",
    tasksCreated: "bool",
  }),
  reviewComments: def("Review comment", "body", {
    roundId: "ref:reviewRounds",
    projectId: "ref:projects",
    author: "text",
    timecode: "text",
    body: "text",
    resolved: "bool",
    taskId: "ref:tasks?",
  }),
  footageClips: def("Clip", "title", {
    projectId: "ref:projects",
    title: "text",
    url: "text",
    tags: "text[]",
    shotType: "text",
    timeOfDay: "text",
    season: "text",
    owner: "text",
    usage: "text",
    expires: "date?",
    reusable: "bool",
    aiTagged: "bool",
  }),
  licences: def("Licence", "asset", {
    projectId: "ref:projects?",
    asset: "text",
    source: "text",
    kind: "text",
    territories: "text",
    start: "date",
    expires: "date?",
  }),
  invoices: def("Invoice", "number", {
    number: "text",
    clientId: "ref:clients",
    projectId: "ref:projects",
    kind: "text",
    amount: "money",
    vatRatePct: "float",
    issued: "date",
    due: "date",
    status: "text",
    paidOn: "date?",
    accountingId: "text?",
    lastReminderOn: "date?",
  }),
  billingMilestones: def("Billing milestone", "label", {
    projectId: "ref:projects",
    kind: "text",
    label: "text",
    pct: "int",
    amount: "money",
    due: "date",
    status: "text",
    invoiceId: "ref:invoices?",
  }),
  freelancerInvoices: def("Freelancer invoice", "reference", {
    crewId: "ref:crew",
    projectId: "ref:projects",
    bookingId: "ref:crewBookings?",
    reference: "text",
    description: "text?",
    amount: "money",
    submitted: "date",
    status: "text",
    approvedBy: "user?",
    paidOn: "date?",
  }),
  purchaseOrders: def("Purchase order", "number", {
    number: "text",
    supplier: "text",
    projectId: "ref:projects",
    category: "text",
    amount: "money",
    status: "text",
  }),
  expenses: def("Expense", "description", {
    userId: "user",
    projectId: "ref:projects?",
    category: "text",
    description: "text",
    amount: "money",
    date: "date",
    receiptUrl: "text?",
    status: "text",
  }),
  usageBuyouts: def("Usage buyout", "asset", {
    clientId: "ref:clients",
    deliverableId: "ref:deliverables?",
    asset: "text",
    media: "text",
    territory: "text",
    start: "date",
    expires: "date",
    renewalFee: "money",
    status: "text",
  }),
  contracts: def("Contract", "party", {
    party: "text",
    partyKind: "text",
    kind: "text",
    clientId: "ref:clients?",
    crewId: "ref:crew?",
    signed: "date?",
    renewal: "date?",
    fileUrl: "text?",
  }),
  clientFeedback: def("Client feedback", "comment", {
    clientId: "ref:clients",
    projectId: "ref:projects",
    date: "date",
    score: "int",
    comment: "text",
  }),
  timeEntries: def("Time entry", "date", {
    userId: "user",
    projectId: "ref:projects",
    taskId: "ref:tasks?",
    date: "date",
    hours: "float",
    billable: "bool",
    note: "text?",
  }),
  leave: def("Leave", "kind", {
    userId: "user",
    kind: "text",
    start: "date",
    end: "date",
    status: "text",
    approverId: "user?",
    note: "text?",
  }),
  projectLinks: def("Project link", "label", {
    projectId: "ref:projects",
    label: "text",
    url: "text",
    kind: "text",
  }),
  /** Small files the hub makes (call sheet PDFs), kept in Storage (integrations/storage). */
  projectFiles: def("Project file", "label", {
    projectId: "ref:projects",
    label: "text",
    fileName: "text",
    filePath: "text",
    contentType: "text",
    sizeBytes: "int",
    kind: "text",
    callSheetId: "ref:callSheets?",
    /** The copy in the project's Google Drive folder, when one was made. */
    driveUrl: "text?",
  }),
  /** Documents sent for e-signature: estimates, statements of work, freelancer agreements, releases. */
  signatureRequests: def("Signature request", "title", {
    projectId: "ref:projects?",
    clientId: "ref:clients?",
    crewId: "ref:crew?",
    kind: "text",
    title: "text",
    signerName: "text",
    signerEmail: "text",
    documentUrl: "text?",
    status: "text",
    token: "text",
    provider: "text",
    externalId: "text?",
    sentAt: "timestamptz?",
    viewedAt: "timestamptz?",
    signedAt: "timestamptz?",
    signedName: "text?",
    signerIp: "text?",
    note: "text?",
  }),
  /** Word templates the team uploads for call sheets; the AI fills one per shoot day. */
  callSheetTemplates: def("Call sheet template", "name", {
    name: "text",
    fileName: "text",
    filePath: "text",
    fields: "text[]",
    isDefault: "bool",
  }),
  assignments: def("Assignment", "personName", {
    kind: "text",
    personId: "text",
    personName: "text",
    projectId: "ref:projects",
    start: "date",
    end: "date",
    hoursPerDay: "float",
    note: "text?",
  }),
  knowledgeDocs: def("Knowledge doc", "title", {
    title: "text",
    kind: "text",
    body: "text",
    tags: "text[]",
    crewVisible: "bool",
    ownerId: "user?",
  }),
  emailThreads: def("Email", "subject", {
    subject: "text",
    fromName: "text",
    fromEmail: "text",
    mailbox: "text",
    ownerId: "user?",
    snippet: "text",
    body: "text",
    receivedAt: "timestamptz",
    clientId: "ref:clients?",
    projectId: "ref:projects?",
    unread: "bool",
    needsReply: "bool",
    summary: "text?",
    draftReply: "text?",
    status: "text",
  }),
  agentRuns: def("Agent run", "agentName", {
    agent: "text",
    agentName: "text",
    trigger: "text",
    date: "date",
    startedAt: "timestamptz",
    finishedAt: "timestamptz?",
    status: "text",
    model: "text",
    mock: "bool",
    inputRef: "text?",
    output: "text?",
    tokens: "int",
    cost: "money",
    approvalId: "text?",
    requestedBy: "user?",
  }),
  agentSettings: def("Agent setting", "agent", {
    agent: "text",
    paused: "bool",
    level: "int",
    model: "text",
    monthlyBudget: "money",
  }),
  /** Agents Leadership adds from Settings → Agents (the built-in ones live in /agents). */
  customAgents: def("Custom agent", "name", {
    agentKey: "text",
    name: "text",
    purpose: "text",
    prompt: "text",
    model: "text",
    level: "int",
    tools: "text[]",
    touchesMoneyOrMessages: "bool",
    monthlyBudget: "money",
    owner: "text",
  }),
  approvals: def("Approval", "title", {
    agent: "text?",
    runId: "text?",
    kind: "text",
    title: "text",
    summary: "text",
    payload: "json",
    recordTable: "text?",
    recordId: "text?",
    projectId: "ref:projects?",
    audience: "text",
    assigneeId: "user?",
    status: "text",
    decidedBy: "user?",
    decidedAt: "timestamptz?",
    aiGenerated: "bool",
  }),
  notifications: def("Notification", "title", {
    userId: "user",
    kind: "text",
    title: "text",
    body: "text?",
    href: "text?",
    readAt: "timestamptz?",
    aiGenerated: "bool",
  }),
  activityLog: def("Activity", "summary", {
    recordTable: "text",
    recordId: "text",
    projectId: "text?",
    action: "text",
    field: "text?",
    oldValue: "text?",
    newValue: "text?",
    actorId: "user?",
    actorName: "text",
    summary: "text",
  }),
  comments: def("Comment", "body", {
    recordTable: "text",
    recordId: "text",
    projectId: "ref:projects?",
    authorId: "user?",
    authorName: "text",
    body: "text",
    audience: "text",
    mentions: "text[]",
  }),
  savedViews: def("Saved view", "name", {
    userId: "user",
    tableKey: "text",
    name: "text",
    shared: "bool",
    config: "json",
  }),
  customOptions: def("Dropdown option", "label", {
    optionSet: "text",
    value: "text",
    label: "text",
    tone: "text",
    position: "int",
  }),
  backups: def("Backup", "runAt", {
    runAt: "timestamptz",
    kind: "text",
    status: "text",
    sizeMb: "float",
    tables: "int",
    rows: "int",
    checksum: "text?",
    driveUrl: "text?",
    secondCopyUrl: "text?",
    verified: "bool",
    note: "text?",
  }),
  /** Workspace-wide settings Leadership edits in Settings (e.g. the Drive folder template). */
  workspaceSettings: def("Workspace setting", "key", {
    key: "text",
    value: "json",
  }),
  integrations: def("Integration", "name", {
    key: "text",
    name: "text",
    purpose: "text",
    status: "text",
    lastSyncAt: "timestamptz?",
    error: "text?",
    envKeys: "text[]",
  }),
  restoreTests: def("Restore test", "date", {
    date: "date",
    byName: "text",
    backupId: "ref:backups?",
    result: "text",
    note: "text?",
  }),
} satisfies Record<string, TableDef>;

export type TableName = keyof typeof REGISTRY;

/** The row type of each table. */
export type Rows = {
  profiles: T.Profile;
  staffRates: T.StaffRate;
  clients: T.Client;
  contacts: T.Contact;
  leads: T.Lead;
  estimates: T.Estimate;
  estimateLines: T.EstimateLine;
  rateCard: T.RateCardItem;
  packages: T.Package;
  packagePrices: T.PackagePrice;
  caseStudies: T.CaseStudy;
  pitches: T.Pitch;
  projects: T.Project;
  projectFinancials: T.ProjectFinancials;
  budgetLines: T.BudgetLine;
  tasks: T.Task;
  checkIns: T.CheckIn;
  briefs: T.Brief;
  decks: T.Deck;
  deckSections: T.DeckSection;
  shots: T.Shot;
  locations: T.Location;
  shootDays: T.ShootDay;
  weatherChecks: T.WeatherCheck;
  callSheets: T.CallSheet;
  callSheetConfirmations: T.CallSheetConfirmation;
  offloadLogs: T.OffloadLog;
  incidents: T.Incident;
  equipment: T.Equipment;
  kitBookings: T.KitBooking;
  crew: T.Crew;
  crewRates: T.CrewRate;
  crewAvailability: T.CrewAvailability;
  crewBookings: T.CrewBooking;
  crewSearches: T.CrewSearch;
  crewSearchResults: T.CrewSearchResult;
  suppliers: T.Supplier;
  deliverables: T.Deliverable;
  reviewRounds: T.ReviewRound;
  reviewComments: T.ReviewComment;
  footageClips: T.FootageClip;
  licences: T.Licence;
  invoices: T.Invoice;
  billingMilestones: T.BillingMilestone;
  freelancerInvoices: T.FreelancerInvoice;
  purchaseOrders: T.PurchaseOrder;
  expenses: T.Expense;
  usageBuyouts: T.UsageBuyout;
  contracts: T.Contract;
  clientFeedback: T.ClientFeedback;
  timeEntries: T.TimeEntry;
  leave: T.Leave;
  projectLinks: T.ProjectLink;
  projectFiles: T.ProjectFile;
  signatureRequests: T.SignatureRequest;
  callSheetTemplates: T.CallSheetTemplate;
  assignments: T.Assignment;
  knowledgeDocs: T.KnowledgeDoc;
  emailThreads: T.EmailThread;
  agentRuns: T.AgentRun;
  agentSettings: T.AgentSetting;
  customAgents: T.CustomAgent;
  approvals: T.Approval;
  notifications: T.Notification;
  activityLog: T.ActivityEntry;
  comments: T.Comment;
  savedViews: T.SavedView;
  customOptions: T.CustomOptionRow;
  backups: T.Backup;
  workspaceSettings: T.WorkspaceSetting;
  integrations: T.Integration;
  restoreTests: T.RestoreTest;
};

export type Row<N extends TableName> = Rows[N];

export const TABLE_NAMES = Object.keys(REGISTRY) as TableName[];

/** Tables "Restore starting records" replaces: everything but people and workspace settings. */
export const RESEEDED = (table: TableName) => table !== "profiles" && table !== "workspaceSettings";

/**
 * Columns added by a patch after the live database was set up. Until the patch
 * has run they don't exist, so the Supabase store leaves them out when empty
 * and drops them (and tries again) if Postgres says the column is missing.
 */
export const LATE_COLUMNS: Partial<Record<TableName, string[]>> = {
  projects: ["code", "archivedAt"],
  projectFiles: ["driveUrl"],
  budgetLines: ["final"],
};

export function snake(name: string): string {
  return name.replace(/[A-Z]/g, (char) => `_${char.toLowerCase()}`);
}

export function sqlTableName(table: TableName): string {
  return snake(table);
}

export function isTableName(value: string): value is TableName {
  return Object.hasOwn(REGISTRY, value);
}

/** The audit columns every table has (CLAUDE.md rule 6). */
export const AUDIT_FIELDS = ["id", "createdAt", "updatedAt", "createdBy", "updatedBy", "actorType"] as const;
