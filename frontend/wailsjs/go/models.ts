export namespace main {
	
	export class AlertPolicy {
	    failedUnlockThreshold: number;
	    notifyOnAutoDelete: boolean;
	    notifyOnFailedUnlock: boolean;
	
	    static createFrom(source: any = {}) {
	        return new AlertPolicy(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.failedUnlockThreshold = source["failedUnlockThreshold"];
	        this.notifyOnAutoDelete = source["notifyOnAutoDelete"];
	        this.notifyOnFailedUnlock = source["notifyOnFailedUnlock"];
	    }
	}
	export class BrowserBridgeStatus {
	    running: boolean;
	    address: string;
	    token: string;
	
	    static createFrom(source: any = {}) {
	        return new BrowserBridgeStatus(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.running = source["running"];
	        this.address = source["address"];
	        this.token = source["token"];
	    }
	}
	export class GenerateRequest {
	    length: number;
	    upper: boolean;
	    digits: boolean;
	    symbols: boolean;
	    excludeAmbiguous: boolean;
	
	    static createFrom(source: any = {}) {
	        return new GenerateRequest(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.length = source["length"];
	        this.upper = source["upper"];
	        this.digits = source["digits"];
	        this.symbols = source["symbols"];
	        this.excludeAmbiguous = source["excludeAmbiguous"];
	    }
	}
	export class GenerateResponse {
	    password: string;
	    score: number;
	
	    static createFrom(source: any = {}) {
	        return new GenerateResponse(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.password = source["password"];
	        this.score = source["score"];
	    }
	}
	export class InitRequest {
	    masterPassword: string;
	
	    static createFrom(source: any = {}) {
	        return new InitRequest(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.masterPassword = source["masterPassword"];
	    }
	}
	export class QuickAccessActionResult {
	    ok: boolean;
	    message: string;
	
	    static createFrom(source: any = {}) {
	        return new QuickAccessActionResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.ok = source["ok"];
	        this.message = source["message"];
	    }
	}
	export class Status {
	    initialized: boolean;
	    unlocked: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Status(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.initialized = source["initialized"];
	        this.unlocked = source["unlocked"];
	    }
	}
	export class RefreshResponse {
	    status: Status;
	    dashboard?: vault.DashboardData;
	
	    static createFrom(source: any = {}) {
	        return new RefreshResponse(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.status = this.convertValues(source["status"], Status);
	        this.dashboard = this.convertValues(source["dashboard"], vault.DashboardData);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class SMTPSettings {
	    host: string;
	    port: number;
	    username: string;
	    password: string;
	    from: string;
	    to: string;
	    useTLS: boolean;
	    enabled: boolean;
	
	    static createFrom(source: any = {}) {
	        return new SMTPSettings(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.host = source["host"];
	        this.port = source["port"];
	        this.username = source["username"];
	        this.password = source["password"];
	        this.from = source["from"];
	        this.to = source["to"];
	        this.useTLS = source["useTLS"];
	        this.enabled = source["enabled"];
	    }
	}
	
	export class UnlockRequest {
	    masterPassword: string;
	
	    static createFrom(source: any = {}) {
	        return new UnlockRequest(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.masterPassword = source["masterPassword"];
	    }
	}

}

export namespace vault {
	
	export class CredentialFilter {
	    query: string;
	    category: string;
	    favoritesOnly: boolean;
	    recentOnly: boolean;
	
	    static createFrom(source: any = {}) {
	        return new CredentialFilter(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.query = source["query"];
	        this.category = source["category"];
	        this.favoritesOnly = source["favoritesOnly"];
	        this.recentOnly = source["recentOnly"];
	    }
	}
	export class CredentialInput {
	    title: string;
	    websiteUrl: string;
	    username: string;
	    password: string;
	    notes: string;
	    category: string;
	    tags: string[];
	    favorite: boolean;
	    iconUrl: string;
	
	    static createFrom(source: any = {}) {
	        return new CredentialInput(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.title = source["title"];
	        this.websiteUrl = source["websiteUrl"];
	        this.username = source["username"];
	        this.password = source["password"];
	        this.notes = source["notes"];
	        this.category = source["category"];
	        this.tags = source["tags"];
	        this.favorite = source["favorite"];
	        this.iconUrl = source["iconUrl"];
	    }
	}
	export class CredentialSummary {
	    id: string;
	    title: string;
	    websiteUrl: string;
	    username: string;
	    category: string;
	    tags: string[];
	    favorite: boolean;
	    iconUrl: string;
	    lastAccessed: string;
	    accessCount: number;
	    passwordScore: number;
	
	    static createFrom(source: any = {}) {
	        return new CredentialSummary(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.title = source["title"];
	        this.websiteUrl = source["websiteUrl"];
	        this.username = source["username"];
	        this.category = source["category"];
	        this.tags = source["tags"];
	        this.favorite = source["favorite"];
	        this.iconUrl = source["iconUrl"];
	        this.lastAccessed = source["lastAccessed"];
	        this.accessCount = source["accessCount"];
	        this.passwordScore = source["passwordScore"];
	    }
	}
	export class CredentialView {
	    id: string;
	    title: string;
	    websiteUrl: string;
	    username: string;
	    password: string;
	    notes: string;
	    category: string;
	    tags: string[];
	    favorite: boolean;
	    iconUrl: string;
	    createdAt: string;
	    modifiedAt: string;
	    lastAccessed: string;
	    accessCount: number;
	    passwordScore: number;
	
	    static createFrom(source: any = {}) {
	        return new CredentialView(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.title = source["title"];
	        this.websiteUrl = source["websiteUrl"];
	        this.username = source["username"];
	        this.password = source["password"];
	        this.notes = source["notes"];
	        this.category = source["category"];
	        this.tags = source["tags"];
	        this.favorite = source["favorite"];
	        this.iconUrl = source["iconUrl"];
	        this.createdAt = source["createdAt"];
	        this.modifiedAt = source["modifiedAt"];
	        this.lastAccessed = source["lastAccessed"];
	        this.accessCount = source["accessCount"];
	        this.passwordScore = source["passwordScore"];
	    }
	}
	export class DashboardData {
	    totalCredentials: number;
	    sharedCredentials: number;
	    favorites: number;
	    recent: CredentialView[];
	    categoryCounts: Record<string, number>;
	    weakCount: number;
	    reusedCount: number;
	    vaultCreatedAt: string;
	    shortcut: string;
	
	    static createFrom(source: any = {}) {
	        return new DashboardData(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.totalCredentials = source["totalCredentials"];
	        this.sharedCredentials = source["sharedCredentials"];
	        this.favorites = source["favorites"];
	        this.recent = this.convertValues(source["recent"], CredentialView);
	        this.categoryCounts = source["categoryCounts"];
	        this.weakCount = source["weakCount"];
	        this.reusedCount = source["reusedCount"];
	        this.vaultCreatedAt = source["vaultCreatedAt"];
	        this.shortcut = source["shortcut"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class FindingItem {
	    id: string;
	    title: string;
	
	    static createFrom(source: any = {}) {
	        return new FindingItem(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.title = source["title"];
	    }
	}
	export class ImportResult {
	    imported: number;
	    skipped: number;
	    errors: string[];
	
	    static createFrom(source: any = {}) {
	        return new ImportResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.imported = source["imported"];
	        this.skipped = source["skipped"];
	        this.errors = source["errors"];
	    }
	}
	export class Preferences {
	    autoLockMinutes: number;
	    clipboardClearSeconds: number;
	    quickAccessShortcut: string;
	    compactMode: boolean;
	    lockOnSessionLock: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Preferences(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.autoLockMinutes = source["autoLockMinutes"];
	        this.clipboardClearSeconds = source["clipboardClearSeconds"];
	        this.quickAccessShortcut = source["quickAccessShortcut"];
	        this.compactMode = source["compactMode"];
	        this.lockOnSessionLock = source["lockOnSessionLock"];
	    }
	}
	export class QuickAccessData {
	    favorites: CredentialSummary[];
	    recent: CredentialSummary[];
	    all: CredentialSummary[];
	    shortcut: string;
	    locked: boolean;
	
	    static createFrom(source: any = {}) {
	        return new QuickAccessData(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.favorites = this.convertValues(source["favorites"], CredentialSummary);
	        this.recent = this.convertValues(source["recent"], CredentialSummary);
	        this.all = this.convertValues(source["all"], CredentialSummary);
	        this.shortcut = source["shortcut"];
	        this.locked = source["locked"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class SecureFileView {
	    id: string;
	    name: string;
	    sizeBytes: number;
	    createdAt: string;
	    expiresAt: string;
	    expired: boolean;
	    storagePath: string;
	
	    static createFrom(source: any = {}) {
	        return new SecureFileView(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.sizeBytes = source["sizeBytes"];
	        this.createdAt = source["createdAt"];
	        this.expiresAt = source["expiresAt"];
	        this.expired = source["expired"];
	        this.storagePath = source["storagePath"];
	    }
	}
	export class SecurityReport {
	    weak: FindingItem[];
	    reused: FindingItem[];
	    duplicates: FindingItem[];
	    total: number;
	    strong: number;
	
	    static createFrom(source: any = {}) {
	        return new SecurityReport(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.weak = this.convertValues(source["weak"], FindingItem);
	        this.reused = this.convertValues(source["reused"], FindingItem);
	        this.duplicates = this.convertValues(source["duplicates"], FindingItem);
	        this.total = source["total"];
	        this.strong = source["strong"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

