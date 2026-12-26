import { GlassLabComponent } from '../../shared/components/glass-lab/glass-lab.component';
import { GlassMaterialService } from '../../shared/glass-material.service';
import { PointsIndicatorComponent } from '../../shared/components/points-indicator/points-indicator.component';
import { shatterGlass } from '../../shared/glass-shatter';
import { GlassTimePickerComponent } from '../../shared/components/glass-time-picker/glass-time-picker.component';
import { GlassPopoverComponent } from '../../shared/components/glass-popover/glass-popover.component';
import { CalendarComponent } from '../../shared/components/calendar/calendar.component';
import { GlassModalComponent } from '../../shared/components/glass-modal/glass-modal.component';
import { PinInputComponent } from '../../shared/components/pin-input/pin-input.component';
import { PinModalComponent } from '../../shared/components/pin-modal/pin-modal.component';
import { BUILD_COMMIT } from './build-commit';
import { LiquidGlassNavComponent, LiquidGlassNavItemComponent } from 'angular-liquid-glass';
import { CommonModule } from '@angular/common';
import { AfterViewInit, ChangeDetectorRef, Component, ElementRef, inject, OnDestroy, OnInit, signal, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ImageCroppedEvent, ImageCropperComponent } from 'ngx-image-cropper';
import { catchError, firstValueFrom, of } from 'rxjs';
import { HouseMemberResponse, ROLE_ADMIN, ROLE_OWNER, ROLE_MEMBER, roleName } from '../../core/models/house.model';
import { DashboardResponse, DashboardTaskInstanceResponse } from '../../core/models/task-instance.model';
import { CreateTaskRequest, RECURRENCE_DAYS, RecurrenceDay, TaskResponse, UpdateTaskRequest } from '../../core/models/task.model';
import { CreateUserRequest, UpdateUserRequest } from '../../core/models/user.model';
import { ApiService, DashboardPointsResponse, HouseUserResponse, TaskSearchResult } from '../../core/services/api.service';
import { AppStateService } from '../../core/state/app-state.service';

interface TimeSlot {
    time: string;
    hour: number;
    tasks: DashboardTaskInstanceResponse[];
}


type ProfilePinMode = 'validate' | 'setup';
type ProfilePinContext = 'change' | 'reauth';

@Component({
    selector: 'app-dashboard',
    standalone: true,
    imports: [GlassLabComponent, PointsIndicatorComponent, GlassTimePickerComponent, GlassPopoverComponent, CalendarComponent, GlassModalComponent, PinInputComponent, PinModalComponent, CommonModule, FormsModule, ImageCropperComponent, LiquidGlassNavComponent, LiquidGlassNavItemComponent],
    templateUrl: './dashboard.component.html',
    styleUrl: './dashboard.component.css',
    host: {
        '(window:beforeinstallprompt)': 'onInstallPrompt($event)',
        '(window:appinstalled)': 'onAppInstalled()',
        '(window:keydown.escape)': 'onEscapeKey()',
        '(window:popstate)': 'onNavigationGesture($event)',
        '(window:mousemove)': 'onUserActivity()',
        '(window:keydown)': 'onUserActivity()',
        '(window:click)': 'onUserActivity(); closeTaskMenus($event)',
        '(window:scroll)': 'onWindowScroll()',
        '(window:touchstart)': 'onUserActivity()',
    },
})
export class DashboardComponent implements OnInit, AfterViewInit, OnDestroy {
    readonly buildCommit = BUILD_COMMIT;
    readonly glassMaterial = inject(GlassMaterialService);
    readonly showGlassLab = signal(false);
    get taskAssigneeLabel(): string { const member = this.houseUsers().find(m => m.userId === Number(this.taskForm.userId)); return member ? '@' + member.user.username : 'Sin asignar'; }
    installAvailable = signal(false);
    private installPrompt: (Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }) | null = null;

    onInstallPrompt(event: Event): void {
        event.preventDefault();
        this.installPrompt = event as typeof this.installPrompt;
        this.installAvailable.set(!window.matchMedia('(display-mode: standalone)').matches);
    }

    async installApp(): Promise<void> {
        if (!this.installPrompt) return;
        const prompt = this.installPrompt;
        await prompt.prompt();
        await prompt.userChoice;
        this.onAppInstalled();
    }

    onAppInstalled(): void {
        this.installPrompt = null;
        this.installAvailable.set(false);
    }

    private state = inject(AppStateService);
    private router = inject(Router);
    private api = inject(ApiService);
    private cdr = inject(ChangeDetectorRef);

    dashboard = signal<DashboardResponse | null>(null);
    members = signal<HouseMemberResponse[]>(this.state.houseMembers());
    houseUsers = signal<HouseUserResponse[]>([]);
    membersOnly = signal(false);
    private get membersOnlyStorageKey(): string | null {
        const houseId = this.currentHouse?.id;
        const userId = this.currentUser?.id;
        return houseId != null && userId != null ? `taskmanager:members-only:${houseId}:${userId}` : null;
    }
    private restoreMembersOnly(): void {
        const key = this.membersOnlyStorageKey;
        this.membersOnly.set(false);
        if (!this.isAdmin || !key || typeof window === 'undefined') return;
        try { this.membersOnly.set(window.localStorage.getItem(key) === 'true'); } catch { /* Storage unavailable. */ }
    }
    private persistMembersOnly(): void {
        const key = this.membersOnlyStorageKey;
        if (!key || typeof window === 'undefined') return;
        try { window.localStorage.setItem(key, String(this.membersOnly())); } catch { /* Keep the in-memory preference. */ }
    }
    get visibleHouseUsers(): HouseUserResponse[] {
        return this.isAdmin && this.membersOnly() ? this.houseUsers().filter(member => member.roleId === ROLE_MEMBER) : this.houseUsers();
    }
    toggleMembersOnly(): void {
        if (!this.isAdmin || this.loading()) return;
        this.membersOnly.update(value => !value);
        this.persistMembersOnly();
        const selected = this.selectedUserId();
        if (selected !== null && !this.visibleHouseUsers.some(member => member.userId === selected)) this.selectedUserId.set(null);
        this.loadDashboard(true);
    }
    loading = signal(false);
    error = signal('');
    sessionPoints = signal<DashboardPointsResponse | null>(null);
    loadingSessionPoints = signal(false);
    animatedTodayPoints = signal(0);
    animatedMonthPoints = signal(0);
    pointsPulse = signal(false);
    private activeShatters = new Set<() => void>();
    showAllCompletedMessage = signal(false);
    headerHeight = signal(0);
    compactProgressVisible = signal(false);
    compactFilterOpen = signal(false);
    taskActionTarget = signal<DashboardTaskInstanceResponse | null>(null);
    get compactFilterLabel(): string { return this.houseUsers().find(m => m.userId === this.selectedUserId())?.user.username ?? 'Todos'; }
    get compactDateLabel(): string { return new Intl.DateTimeFormat('es-MX', { weekday:'short', day:'numeric', month:'short' }).format(this.selectedDate()); }
    hideDateNavWhileScrolling = signal(false);
    isAtScrollTop = signal(true);

    selectedUserId = signal<number | null>(null);
    showCreateModal = signal(false);
    selectedDate = signal(new Date());
    currentClockMs = signal(Date.now());
    completingTaskIds = signal<Record<number, boolean>>({});
    deletingTaskIds = signal<Record<number, boolean>>({});
    creatingTask = signal(false);
    createTaskError = signal('');
    editingTaskId = signal<number | null>(null);
    cloningTask = signal(false);
    taskColorPickerOpen = false;

    taskInstructions = signal<DashboardTaskInstanceResponse | null>(null);
    openTaskInstructions(task: DashboardTaskInstanceResponse): void {
        if (this.isAdmin) return;
        this.taskInstructions.set(task);

    }
    taskImageFile = signal<File | undefined>(undefined);
    taskCroppedImage = signal<string | undefined>(undefined);

    showProfileModal = signal(false);
    profilePhotoMenuOpen = signal(false);
    savingProfile = signal(false);
    profileError = signal('');
    profileForm: { name: string; image?: string } = { name: '', image: undefined };
    profileImageFile = signal<File | undefined>(undefined);
    profileCroppedImage = signal<string | undefined>(undefined);
    readonly pinSlotCount = 4;
    showProfilePinModal = signal(false);
    profilePinMode = signal<ProfilePinMode>('validate');
    profilePinContext = signal<ProfilePinContext>('change');
    profilePinSubmitting = signal(false);
    profilePinError = signal('');
    profilePinCurrent = '';
    profilePinNew = '';
    profilePinConfirm = '';
    showProfilePinCurrent = false;
    showProfilePinNew = false;
    showProfilePinConfirm = false;

    showAlertModal = signal(false);
    alertModalTitle = signal('Aviso');
    alertModalMessage = signal('');
    alertModalConfirmOnly = signal(true);
    alertModalConfirmText = signal('Aceptar');
    alertModalCancelText = signal('Cancelar');
    private alertModalAction: (() => void) | null = null;

    // Gestión de usuarios
    showMembersModal = signal(false);
    searchQuery = signal('');
    searchResults = signal<any[]>([]);
    searching = signal(false);
    taskSearchQuery = signal('');
    taskSearchResults = signal<TaskSearchResult[]>([]);
    taskSearching = signal(false);
    showTaskSearchPopover = signal(false);
    taskSearchError = signal('');
    updatingMemberId = signal<number | null>(null);
    managingRoleId = signal<number | null>(null);

    // Crear nuevo usuario
    showCreateUserForm = signal(false);
    creatingNewUser = signal(false);
    createUserError = signal('');
    newUserForm = signal({
        name: '',
        email: '',
        username: '',
        roleForNewHouse: 3, // Member by default
    });

    recurrenceDays = RECURRENCE_DAYS;
    @ViewChild('titleInput') titleInput?: ElementRef<HTMLInputElement>;
    @ViewChild('taskSearchInput') taskSearchInput?: ElementRef<HTMLInputElement>;
    @ViewChild('profilePinCurrentInput') profilePinCurrentInput?: PinInputComponent;
    @ViewChild('profilePinNewInput') profilePinNewInput?: PinInputComponent;
    @ViewChild('profilePinConfirmInput') profilePinConfirmInput?: PinInputComponent;

    taskForm: CreateTaskRequest = this.getDefaultTaskForm();

    private pointsPulseTimeout?: ReturnType<typeof setTimeout>;
    private todayPointsRaf?: number;
    private monthPointsRaf?: number;
    private clockInterval?: ReturnType<typeof setInterval>;
    private inactivityTimeout?: ReturnType<typeof setTimeout>;
    private taskSearchDebounceTimeout?: ReturnType<typeof setTimeout>;
    private lastActivityEventAt = 0;
    private lastAutoScrollContext?: string;
    private skipNextDashboardAutoScroll = false;
    private suppressAutoScrollLoadsRemaining = 0;
    private lastCompletionCelebrationContext?: string;
    private readonly gestureGuardStateKey = '__tmDashboardGestureGuard';
    private readonly inactivityTimeoutMs = 60_000;

    get currentHouse() {
        return this.state.currentHouse();
    }

    get currentUser() {
        return this.state.currentUser();
    }

    get tasks(): DashboardTaskInstanceResponse[] {
        const tasks = this.dashboard()?.todayInstances ?? [];
        return this.isAdmin && this.membersOnly() ? tasks.filter(task => this.visibleHouseUsers.some(member => member.userId === task.assignedTo)) : tasks;
    }

    get selectedDateTitle(): string {
        const date = this.selectedDate();
        const days = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
        const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
        return `${days[date.getDay()]}, ${date.getDate()} de ${months[date.getMonth()]} del ${date.getFullYear()}`;
    }

    get selectedDateInputValue(): string {
        return this.toIsoDate(this.selectedDate());
    }

    get todayInputValue(): string {
        return this.toIsoDate(new Date());
    }

    get pendingTimeSlots(): TimeSlot[] {
        if (this.isAdmin) return this.timeSlots.filter(slot => slot.tasks.length > 0);
        return this.timeSlots.map(slot => ({ ...slot, tasks: slot.tasks.filter(task => !task.completed) }))
            .filter(slot => slot.tasks.length > 0);
    }

    get timeSlots(): TimeSlot[] {
        const slots = new Map<number, TimeSlot>();

        for (let h = 0; h < 24; h++) {
            slots.set(h, { time: this.formatHour(h), hour: h, tasks: [] });
        }

        for (const task of this.tasks) {
            if (task.startTime) {
                const [hour] = task.startTime.split(':');
                const parsedHour = Number.parseInt(hour, 10);
                if (slots.has(parsedHour)) {
                    slots.get(parsedHour)!.tasks.push(task);
                }
            } else {
                slots.get(0)!.tasks.push(task);
            }
        }

        slots.forEach((slot) => {
            slot.tasks.sort((a, b) => (a.startTime || '00:00').localeCompare(b.startTime || '00:00'));
        });

        if (this.tasks.length > 0) {
            return Array.from(slots.values()).filter((slot) => slot.tasks.length > 0);
        }

        return Array.from(slots.values());
    }

    get userRole(): number {
        const house = this.currentHouse;
        if (!house) return 0;
        const member = this.members().find((m) => m.userId === this.currentUser?.id);
        return member?.roleId ?? 0;
    }

    get isAdmin(): boolean {
        return this.userRole === ROLE_OWNER || this.userRole === ROLE_ADMIN;
    }

    get isOwner(): boolean {
        return this.userRole === ROLE_OWNER;
    }

    get canUseDashboardDateNav(): boolean {
        return this.userRole === ROLE_OWNER || this.userRole === ROLE_ADMIN;
    }

    get hourHeaderStickyTop(): number {
        return Math.max(0, this.getStickyOffset());
    }

    ngOnInit(): void {
        if (!this.currentHouse) {
            this.router.navigate(['/onboarding'], { replaceUrl: true });
            return;
        }

        if (!this.currentUser) {
            this.router.navigate(['/onboarding/select-user'], { replaceUrl: true });
            return;
        }

        this.initGestureNavigationGuard();

        this.startClockTicker();
        this.startInactivityTimer();

        if (this.shouldRequireRefreshPin()) {
            this.openRefreshPinModal();
            return;
        }

        if (!this.isAdmin && this.currentUser?.id) {
            this.selectedUserId.set(this.currentUser.id);
        }
        this.loadDashboardSession();
    }

    boardWide = signal(false);
    get boardMode(): boolean { return this.isAdmin && this.boardWide(); }
    boardCompleted(tasks: DashboardTaskInstanceResponse[]): number { return tasks.filter(task => task.completed).length; }
    get boardColumns() {
        const columns = this.visibleHouseUsers.map(member => ({
            id: member.userId, name: member.user.username,
            tasks: this.tasks.filter(task => task.assignedTo === member.userId)
                .sort((a,b) => (a.startTime || '00:00').localeCompare(b.startTime || '00:00'))
        }));
        const other = this.tasks.filter(task => !columns.some(column => column.id === task.assignedTo));
        if (other.length) columns.push({id: 0, name: 'Sin asignar', tasks: other});
        return columns;
    }
    private scrollBoardColumns(userId?: number): void {
        if (typeof document === 'undefined' || this.isHistoricalDate || this.isFutureDate) return;
        const now = new Date();
        const minutes = now.getHours()*60 + now.getMinutes();
        for (const column of this.boardColumns) {
            if (userId !== undefined && column.id !== userId) continue;
            const pane = document.getElementById('board-column-' + column.id);
            if (!pane) continue;
            const target = column.tasks.find(t => !t.completed && (this.toMinutesOfDay(t.startTime ?? '') ?? 0) <= minutes)
                ?? column.tasks.find(t => (this.toMinutesOfDay(t.startTime ?? '') ?? 0) >= now.getHours()*60)
                ?? column.tasks[column.tasks.length-1];
            const card = target ? document.getElementById('task-' + target.id) : null;
            pane.scrollTo({top: card ? pane.scrollTop + card.getBoundingClientRect().top - pane.getBoundingClientRect().top - 12 : 0, behavior: 'smooth'});
        }
    }

    private readonly syncVisibleViewport = (): void => {
        if (typeof window === 'undefined') return;
        const wide = window.innerWidth >= 768;
        if (wide !== this.boardWide()) {
            this.boardWide.set(wide);
            if (this.boardMode && this.selectedUserId() !== null) this.selectUser(null);
            else if (this.boardMode) setTimeout(() => this.scrollBoardColumns(), 100);
        }
        const viewport = window.visualViewport;
        const wrapper = document.querySelector<HTMLElement>('.dashboard-wrapper');
        wrapper?.classList.toggle('editor-keyboard-compact', !!viewport && window.innerHeight - viewport.height > 120 && viewport.height < 500);
        wrapper?.style.setProperty('--tm-visible-height', (viewport?.height ?? window.innerHeight) + 'px');
        wrapper?.style.setProperty('--tm-visible-top', (viewport?.offsetTop ?? 0) + 'px');
    };

    ngAfterViewInit(): void {
        if (typeof window !== 'undefined') {
            this.syncVisibleViewport();
            window.visualViewport?.addEventListener('resize', this.syncVisibleViewport);
            window.visualViewport?.addEventListener('scroll', this.syncVisibleViewport);
            window.addEventListener('resize', this.syncVisibleViewport);
        }
        const headerEl = document.querySelector('.dashboard-header');
        if (headerEl) {
            this.headerHeight.set(headerEl.getBoundingClientRect().height);
        }

        this.updateDateNavVisibilityByScroll();
    }

    ngOnDestroy(): void {
        for (const cancel of this.activeShatters) cancel();
        this.activeShatters.clear();
        if (typeof window !== 'undefined') {
            window.visualViewport?.removeEventListener('resize', this.syncVisibleViewport);
            window.visualViewport?.removeEventListener('scroll', this.syncVisibleViewport);
            window.removeEventListener('resize', this.syncVisibleViewport);
        }
        if (this.clockInterval) {
            clearInterval(this.clockInterval);
        }

        if (this.taskSearchDebounceTimeout) {
            clearTimeout(this.taskSearchDebounceTimeout);
            this.taskSearchDebounceTimeout = undefined;
        }

        this.clearInactivityTimer();
    }

    onUserActivity(): void {
        const now = Date.now();
        if (now - this.lastActivityEventAt < 1000) {
            return;
        }

        this.lastActivityEventAt = now;
        this.resetInactivityTimer();
    }

    onWindowScroll(): void {
        this.onUserActivity();
        this.updateDateNavVisibilityByScroll();
        const progress = document.querySelector('.daily-progress');
        const header = document.querySelector('.dashboard-header');
        this.compactProgressVisible.set(!!progress && !!header && progress.getBoundingClientRect().bottom <= header.getBoundingClientRect().bottom);

    }

    scrollToTop(): void {
        if (this.boardMode) { this.scrollBoardColumns(); return; }
        this.scrollWindowTo(0);
    }

    scrollToCurrentHour(): void {
        if (!this.timeSlots.length) {
            this.scrollWindowTo(0);
            return;
        }

        const currentHour = new Date().getHours();
        const sortedSlots = [...this.timeSlots].sort((a, b) => a.hour - b.hour);
        const targetSlot =
            sortedSlots.find((slot) => slot.hour === currentHour) ??
            sortedSlots.find((slot) => slot.hour > currentHour) ??
            sortedSlots[sortedSlots.length - 1];

        if (!targetSlot) {
            this.scrollWindowTo(0);
            return;
        }

        const el = document.getElementById(`slot-${targetSlot.hour}`);
        if (!el) {
            this.scrollWindowTo(0);
            return;
        }

        const top = el.getBoundingClientRect().top + window.scrollY - this.getStickyOffset() - this.getAutoScrollViewportOffset();
        this.scrollWindowTo(top);
    }

    private updateDateNavVisibilityByScroll(): void {
        const isAtTop = this.isWindowAtTop();
        this.isAtScrollTop.set(isAtTop);

        if (!this.canUseDashboardDateNav) {
            this.hideDateNavWhileScrolling.set(false);
            return;
        }

        this.hideDateNavWhileScrolling.set(!isAtTop);
    }

    private isWindowAtTop(): boolean {
        return typeof window === 'undefined' || window.scrollY <= 2;
    }

    loadMembers(): void {
        const house = this.currentHouse;
        if (!house) return;
        this.api.getHouseUsers(house.id).subscribe({
            next: (houseUsers) => {
                this.houseUsers.set(houseUsers);
                const members = houseUsers.map(({ user, ...member }) => member);
                this.state.setHouseMembers(members);
                this.members.set(members);
                if (this.boardMode) setTimeout(() => this.scrollBoardColumns(), 100);
            },
        });
    }

    loadDashboard(forceRelevantScroll = false, boardUserId?: number, animateReflow = false, shatteredCard?: HTMLElement): void {
        const house = this.currentHouse;
        const user = this.currentUser;
        if (!house || !user) return;

        if (!forceRelevantScroll) this.loading.set(true);
        this.error.set('');

        const userId = this.isAdmin ? (this.selectedUserId() ?? undefined) : user.id;
        const dashboardDate = this.formatDashboardRequestDate(this.selectedDate());

        this.api.getDashboard(house.id, userId, dashboardDate).subscribe({
            next: (dashboard) => {
                const before = new Map<string, number>();
                if (animateReflow && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                    document.querySelectorAll<HTMLElement>(".task-card[id]").forEach(card => before.set(card.id, card.getBoundingClientRect().top));
                }
                this.dashboard.set(dashboard);
                this.updateAllCompletedStatusAndCelebrate(dashboard, userId, !forceRelevantScroll);
                this.loading.set(false);
                if (shatteredCard) {
                    this.cdr.detectChanges();
                    shatteredCard.style.removeProperty("opacity");
                }
                if (forceRelevantScroll) {
                    const context = `${dashboardDate}|${userId ?? 'all'}`;
                    const scrollWhenReady = () => {
                        const activeContext = `${this.formatDashboardRequestDate(this.selectedDate())}|${this.isAdmin ? (this.selectedUserId() ?? 'all') : this.currentUser?.id}`;
                        if (context !== activeContext || this.loading() || this.error()) return;
                        this.lastAutoScrollContext = `${this.formatDashboardRequestDate(this.selectedDate())}|${this.selectedUserId() ?? 'all'}`;
                        if (this.boardMode) this.scrollBoardColumns(boardUserId);
                        else this.scrollToRelevantSlot();
                    };
                    if (before.size) {
                        // Commit layout and invert positions before the browser paints.
                        this.cdr.detectChanges();
                        {
                            const animations: Animation[] = [];
                            document.querySelectorAll<HTMLElement>(".task-card[id]").forEach(card => {
                                const previous = before.get(card.id);
                                if (previous === undefined) return;
                                const delta = previous - card.getBoundingClientRect().top;
                                if (delta > 1) animations.push(card.animate([{ transform: `translateY(${delta}px)` }, { transform: "translateY(0)" }], { duration: 320, easing: "cubic-bezier(.2,.75,.25,1)" }));
                            });
                            void Promise.allSettled(animations.map(animation => animation.finished)).then(scrollWhenReady);
                        }
                    } else setTimeout(scrollWhenReady, 80);
                    return;
                }
                if (this.suppressAutoScrollLoadsRemaining > 0) {
                    this.suppressAutoScrollLoadsRemaining -= 1;
                    this.lastAutoScrollContext = `${this.formatDashboardRequestDate(this.selectedDate())}|${this.selectedUserId() ?? 'all'}`;
                    return;
                }
                if (this.skipNextDashboardAutoScroll) {
                    this.skipNextDashboardAutoScroll = false;
                    this.lastAutoScrollContext = `${this.formatDashboardRequestDate(this.selectedDate())}|${this.selectedUserId() ?? 'all'}`;
                    return;
                }
                setTimeout(() => this.autoScrollToRelevantSlotIfNeeded(), 80);
            },
            error: () => {
                this.loading.set(false);
                shatteredCard?.style.removeProperty('opacity');
                this.error.set('No se pudo cargar el dashboard.');
            },
        });
    }

    loadSessionPoints(): void {
        const house = this.currentHouse;
        const user = this.currentUser;
        if (!house || !user) return;

        const pointsUserId = this.isAdmin ? (this.selectedUserId() ?? user.id) : user.id;

        this.loadingSessionPoints.set(true);
        this.api.getDashboardPoints(house.id, pointsUserId).subscribe({
            next: (points) => {
                const prevToday = this.animatedTodayPoints();
                const prevMonth = this.animatedMonthPoints();

                this.sessionPoints.set(points);
                this.loadingSessionPoints.set(false);

                this.animatePointsCounters(points.todayPoints, points.monthPoints);

                if (prevToday !== points.todayPoints || prevMonth !== points.monthPoints) {
                    this.pointsPulse.set(true);
                    if (this.pointsPulseTimeout) {
                        clearTimeout(this.pointsPulseTimeout);
                    }
                    this.pointsPulseTimeout = setTimeout(() => this.pointsPulse.set(false), 520);
                }
            },
            error: () => {
                this.loadingSessionPoints.set(false);
            },
        });
    }

    private taskSwipeStart: { id: number; x: number; y: number } | null = null;
    taskSwipeOffset = signal(0);
    taskSwipeId = signal<number | null>(null);

    onTaskSwipeStart(event: TouchEvent, task: DashboardTaskInstanceResponse): void {
        this.cancelTaskSwipe();
        if (event.touches.length !== 1 || !this.canCompleteTask(task) || this.isTaskLoading(task.id)) return;
        const target = event.target as HTMLElement;
        if (target.closest('button, input, select, textarea, a, [role="button"], details')) return;
        const touch = event.touches[0];
        if (touch.clientX < 24 || touch.clientX > window.innerWidth - 24) return;
        this.taskSwipeStart = { id: task.id, x: touch.clientX, y: touch.clientY };
    }

    onTaskSwipeMove(event: TouchEvent, task: DashboardTaskInstanceResponse): void {
        const start = this.taskSwipeStart;
        if (!start || start.id !== task.id || event.touches.length !== 1) return;
        const touch = event.touches[0];
        const dx = touch.clientX - start.x;
        const dy = touch.clientY - start.y;
        if (Math.abs(dy) > 12 && Math.abs(dy) >= Math.abs(dx)) {
            this.cancelTaskSwipe();
            return;
        }
        if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.6) {
            this.taskSwipeId.set(task.id);
            this.taskSwipeOffset.set(Math.max(-100, Math.min(dx, 100)));
        } else {
            this.taskSwipeOffset.set(0);
        }
    }

    onTaskSwipeEnd(event: TouchEvent, task: DashboardTaskInstanceResponse): void {
        const start = this.taskSwipeStart;
        this.cancelTaskSwipe();
        if (!start || start.id !== task.id || event.changedTouches.length !== 1) return;
        const touch = event.changedTouches[0];
        const dx = touch.clientX - start.x;
        const dy = touch.clientY - start.y;
        if (Math.abs(dx) >= 65 && Math.abs(dx) >= Math.abs(dy) * 1.6) this.toggleTaskComplete(task, { x: start.x, y: start.y });
    }

    cancelTaskSwipe(): void {
        this.taskSwipeStart = null;
        this.taskSwipeId.set(null);
        this.taskSwipeOffset.set(0);
    }

    selectUser(userId: number | null): void {
        if (!this.isAdmin) {
            return;
        }
        this.selectedUserId.set(userId);
        this.loadDashboard();
        this.loadSessionPoints();
    }

    goToPreviousDate(): void {
        this.shiftSelectedDate(-1);
    }

    goToNextDate(): void {
        this.shiftSelectedDate(1);
    }

    goToToday(): void {
        const today = new Date();
        this.cancelCalendarTouch();
        this.boardCalendarStart.set(null);
        if (this.toIsoDate(this.selectedDate()) === this.toIsoDate(today)) {
            return;
        }

        this.selectedDate.set(today);
        this.loadDashboard();
    }

    dashboardCalendarOpen = signal(false);
    openDashboardDatePicker(): void {
        if (!this.canUseDashboardDateNav) return;
        this.dashboardCalendarOpen.set(true);
    }

    chooseDashboardCalendarDate(date: Date): void {
        this.dashboardCalendarOpen.set(false);
        this.selectWeekDay(date);
    }

    openCreateModal(): void {
        if (!this.isAdmin) {
            return;
        }

        this.taskForm = this.getDefaultTaskForm();
        this.taskImageFile.set(undefined);
        this.taskCroppedImage.set(undefined);
        this.cloningTask.set(false);
        this.normalizeRecurrenceByDateRange();
        this.createTaskError.set('');
        this.editingTaskId.set(null);
        this.taskFormSnapshot = JSON.stringify(this.taskForm);
        this.showCreateModal.set(true);
        this.focusTitleInput();
    }

    openProfileModal(): void {
        const user = this.currentUser;
        if (!user) {
            return;
        }

        this.profileForm = {
            name: user.name || '',
            image: user.image,
        };
        this.profileError.set('');
        this.profileImageFile.set(undefined);
        this.profileCroppedImage.set(undefined);
        this.savingProfile.set(false);
        this.resetProfilePinFlow();
        this.profilePhotoMenuOpen.set(false);
        this.showProfileModal.set(true);
    }

    closeProfileModal(): void {
        this.profilePhotoMenuOpen.set(false);
        this.showProfileModal.set(false);
        this.savingProfile.set(false);
        this.profileError.set('');
        this.profileImageFile.set(undefined);
        this.profileCroppedImage.set(undefined);
        this.resetProfilePinFlow();
    }

    openProfilePinModal(): void {
        if (!this.currentUser) {
            return;
        }

        this.resetProfilePinFlow();
        this.profilePinContext.set('change');
        this.showProfilePinModal.set(true);
        this.queueProfilePinCurrentFocus();
    }

    closeProfilePinModal(): void {
        if (this.profilePinSubmitting()) {
            return;
        }

        if (this.profilePinContext() === 'reauth') {
            this.resetProfilePinFlow();
            this.logout();
            return;
        }

        this.resetProfilePinFlow();
    }

    updateProfilePinCurrent(value: string): void {
        this.profilePinCurrent = this.normalizePinValue(value);

        if (this.profilePinMode() === 'validate' && this.profilePinCurrent.length === this.pinSlotCount && !this.profilePinSubmitting()) {
            void this.submitProfilePinChange();
        }
    }

    updateProfilePinNew(value: string): void {
        this.profilePinNew = this.normalizePinValue(value);

        if (this.profilePinMode() === 'setup' && this.profilePinNew.length === this.pinSlotCount && !this.profilePinConfirm) {
            this.queueProfilePinConfirmFocus();
        }
    }

    updateProfilePinConfirm(value: string): void {
        this.profilePinConfirm = this.normalizePinValue(value);

        if (this.profilePinMode() === 'setup' && this.profilePinConfirm.length === this.pinSlotCount && !this.profilePinSubmitting()) {
            void this.submitProfilePinChange();
        }
    }

    onProfilePinEnter(): void {
        if (!this.profilePinSubmitting()) {
            void this.submitProfilePinChange();
        }
    }

    getProfilePinModalTitle(): string {
        if (this.profilePinMode() === 'setup') {
            return 'Configurar PIN nuevo';
        }

        return this.profilePinContext() === 'reauth' ? 'Ingresa tu PIN' : 'Ingresa tu PIN actual';
    }

    getProfilePinActionText(): string {
        if (this.profilePinMode() === 'setup') {
            return 'Guardar PIN';
        }

        return this.profilePinContext() === 'reauth' ? 'Entrar' : 'Continuar';
    }

    getProfilePinSlots(value: string): string[] {
        return Array.from({ length: this.pinSlotCount }, (_, index) => value[index] ?? '');
    }

    getProfilePinSlotDisplay(value: string, isVisible: boolean): string {
        if (!value) {
            return '–';
        }

        return isVisible ? value : '●';
    }

    focusProfilePinCurrentInput(): void {
        this.profilePinCurrentInput?.focus();
    }

    focusProfilePinNewInput(): void {
        this.profilePinNewInput?.focus();
    }

    focusProfilePinConfirmInput(): void {
        this.profilePinConfirmInput?.focus();
    }

    toggleProfilePinCurrentVisibility(): void {
        this.showProfilePinCurrent = !this.showProfilePinCurrent;
    }

    toggleProfilePinNewVisibility(): void {
        this.showProfilePinNew = !this.showProfilePinNew;
    }

    toggleProfilePinConfirmVisibility(): void {
        this.showProfilePinConfirm = !this.showProfilePinConfirm;
    }

    async submitProfilePinChange(): Promise<void> {
        const user = this.currentUser;
        if (!user) {
            this.profilePinError.set('No se pudo identificar el usuario actual.');
            return;
        }

        if (this.profilePinMode() === 'validate') {
            if (!this.profilePinCurrent) {
                this.profilePinError.set(this.profilePinContext() === 'reauth' ? 'Ingresa tu PIN.' : 'Ingresa tu PIN actual.');
                this.queueProfilePinCurrentFocus();
                return;
            }

            if (this.profilePinCurrent.length !== this.pinSlotCount) {
                this.profilePinError.set(
                    this.profilePinContext() === 'reauth'
                        ? `El PIN debe tener ${this.pinSlotCount} números.`
                        : `El PIN actual debe tener ${this.pinSlotCount} números.`
                );
                this.queueProfilePinCurrentFocus();
                return;
            }
        } else {
            if (!this.profilePinNew || this.profilePinNew.length !== this.pinSlotCount) {
                this.profilePinError.set(`El PIN nuevo debe tener ${this.pinSlotCount} números.`);
                this.queueProfilePinNewFocus();
                return;
            }

            if (!this.profilePinConfirm || this.profilePinConfirm.length !== this.pinSlotCount) {
                this.profilePinError.set(`Confirma los ${this.pinSlotCount} números del PIN.`);
                this.queueProfilePinConfirmFocus();
                return;
            }

            if (this.profilePinNew !== this.profilePinConfirm) {
                this.profilePinError.set('Los PIN no coinciden.');
                this.queueProfilePinConfirmFocus();
                return;
            }
        }

        this.profilePinSubmitting.set(true);
        this.profilePinError.set('');

        if (this.profilePinMode() === 'validate') {
            const response = await firstValueFrom(
                this.api.validatePin({
                    userId: user.id,
                    pin: this.profilePinCurrent,
                }).pipe(
                    catchError(() =>
                        of({
                            valid: false,
                            code: 'PIN_VALIDATION_FAILED',
                            message: 'No se pudo validar el PIN.',
                            requiresPinSetup: false,
                        })
                    )
                )
            );

            if (this.profilePinContext() === 'reauth') {
                if (response.valid) {
                    this.profilePinSubmitting.set(false);
                    this.resetProfilePinFlow();
                    if (!this.isAdmin && this.currentUser?.id) {
                        this.selectedUserId.set(this.currentUser.id);
                    }
                    this.loadDashboardSession();
                    return;
                }

                if (response.code === 'UNAUTHORIZED') {
                    this.profilePinError.set(response.message ?? 'Sesión no autorizada.');
                    this.profilePinSubmitting.set(false);
                    return;
                }

                this.profilePinCurrent = '';
                this.profilePinError.set(response.message ?? 'PIN incorrecto.');
                this.profilePinSubmitting.set(false);
                this.queueProfilePinCurrentFocus();
                return;
            }

            if (response.valid || response.requiresPinSetup || response.code === 'PIN_SETUP_REQUIRED') {
                this.profilePinMode.set('setup');
                this.profilePinNew = '';
                this.profilePinConfirm = '';
                this.profilePinSubmitting.set(false);
                this.profilePinError.set('');
                this.queueProfilePinNewFocus();
                return;
            }

            if (response.code === 'UNAUTHORIZED') {
                this.profilePinError.set(response.message ?? 'Sesión no autorizada.');
                this.profilePinSubmitting.set(false);
                return;
            }

            this.profilePinCurrent = '';
            this.profilePinError.set('PIN actual incorrecto.');
            this.profilePinSubmitting.set(false);
            this.queueProfilePinCurrentFocus();
            return;
        }

        const createResponse = await firstValueFrom(
            this.api.createPin({
                userId: user.id,
                pin: this.profilePinNew,
                confirmPin: this.profilePinConfirm,
            }).pipe(
                catchError(() =>
                    of({
                        success: false,
                        code: 'PIN_CREATE_FAILED',
                        message: 'No se pudo actualizar el PIN. Intenta de nuevo.',
                    })
                )
            )
        );

        if (!createResponse.success) {
            this.profilePinError.set(createResponse.message ?? 'No se pudo actualizar el PIN. Intenta de nuevo.');
            this.profilePinSubmitting.set(false);
            return;
        }

        this.profilePinSubmitting.set(false);
        this.resetProfilePinFlow();
        this.openInfoModal('PIN actualizado', 'Tu PIN se actualizó correctamente.');
    }

    async onProfileGalleryImageSelected(event: Event): Promise<void> {
        const input = event.target as HTMLInputElement;
        const file = input.files?.[0];
        if (!file) return;

        try {
            this.profileImageFile.set(file);
            this.profileCroppedImage.set(undefined);
            this.profileForm.image = undefined;
            this.profileError.set('');
        } catch {
            this.profileError.set('No se pudo procesar la imagen seleccionada.');
        } finally {
            input.value = '';
        }
    }

    async onProfileCameraImageSelected(event: Event): Promise<void> {
        const input = event.target as HTMLInputElement;
        const file = input.files?.[0];
        if (!file) return;

        try {
            this.profileImageFile.set(file);
            this.profileCroppedImage.set(undefined);
            this.profileForm.image = undefined;
            this.profileError.set('');
        } catch {
            this.profileError.set('No se pudo procesar la foto de la cámara.');
        } finally {
            input.value = '';
        }
    }

    onProfileImageCropped(event: ImageCroppedEvent): void {
        // ngx-image-cropper v9 removed event.base64; use event.blob with FileReader
        const blobSource = event.blob ?? null;
        if (!blobSource) {
            return;
        }

        const reader = new FileReader();
        reader.onload = () => {
            const rawB64 = reader.result as string;
            const img = new Image();
            img.onload = () => {
                const maxSize = 512;
                let { width, height } = img;
                if (width > maxSize || height > maxSize) {
                    const ratio = Math.min(maxSize / width, maxSize / height);
                    width = Math.round(width * ratio);
                    height = Math.round(height * ratio);
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    this.profileCroppedImage.set(rawB64);
                    this.profileForm.image = rawB64;
                    return;
                }
                ctx.drawImage(img, 0, 0, width, height);
                const compressed = canvas.toDataURL('image/jpeg', 0.82);
                this.profileCroppedImage.set(compressed);
                this.profileForm.image = compressed;
            };
            img.onerror = () => {
                this.profileCroppedImage.set(rawB64);
                this.profileForm.image = rawB64;
            };
            img.src = rawB64;
        };
        reader.readAsDataURL(blobSource);
    }

    onProfileImageLoadFailed(): void {
        this.profileImageFile.set(undefined);
        this.profileCroppedImage.set(undefined);
        this.profileError.set('No se pudo cargar la imagen para recortarla.');
    }

    clearProfileImage(): void {
        this.profileForm.image = undefined;
        this.profileImageFile.set(undefined);
        this.profileCroppedImage.set(undefined);
    }

    saveProfile(): void {
        const user = this.currentUser;
        if (!user) {
            return;
        }

        const trimmedName = this.profileForm.name.trim();
        if (!trimmedName) {
            this.profileError.set('El nombre es obligatorio.');
            return;
        }

        const currentName = user.name?.trim() ?? '';
        const nameChanged = trimmedName !== currentName;

        const imagePayload = this.getProfileImagePayload();
        const shouldSyncImage = !!imagePayload;

        if (!nameChanged && !shouldSyncImage) {
            this.showProfileModal.set(false);
            return;
        }

        this.savingProfile.set(true);
        this.profileError.set('');

        if (nameChanged) {
            const request: UpdateUserRequest = { name: trimmedName };
            this.api.updateUser(user.id, request).subscribe({
                next: (updatedUser) => {
                    if (shouldSyncImage && imagePayload) {
                        this.patchProfileImage(user.id, imagePayload, updatedUser);
                        return;
                    }
                    this.applyUpdatedUser(updatedUser);
                },
                error: () => {
                    this.savingProfile.set(false);
                    this.profileError.set('No se pudo actualizar tu perfil. Intenta de nuevo.');
                },
            });
            return;
        }

        if (shouldSyncImage && imagePayload) {
            this.patchProfileImage(user.id, imagePayload, user);
        }
    }

    getCurrentUserImage(): string | undefined {
        return this.currentUser?.image;
    }

    getCurrentUserInitial(): string {
        const name = this.currentUser?.name?.trim();
        if (name) {
            return name.charAt(0).toUpperCase();
        }

        const username = this.currentUser?.username?.trim();
        return username ? username.charAt(0).toUpperCase() : '?';
    }

    private patchProfileImage(userId: number, image: string, fallbackUser: HouseUserResponse['user']): void {
        this.api.updateUserImage(userId, { image }).subscribe({
            next: (updatedUser) => this.applyUpdatedUser(updatedUser),
            error: () => {
                this.api.getUser(userId).subscribe({
                    next: (freshUser) => this.applyUpdatedUser(freshUser),
                    error: () => this.applyUpdatedUser(fallbackUser),
                });
            },
        });
    }

    private getProfileImagePayload(): string | undefined {
        const croppedImage = this.profileCroppedImage()?.trim();
        if (this.profileImageFile()) {
            return croppedImage || undefined;
        }

        const image = this.profileForm.image?.trim();
        if (!image) {
            return undefined;
        }

        if (/^data:/i.test(image)) {
            return image;
        }

        return this.extractImageUuid(image);
    }

    private extractImageUuid(image: string): string {
        const sanitized = image.split('?')[0].split('#')[0];
        const parts = sanitized.split('/').filter(Boolean);
        return parts.length ? parts[parts.length - 1] : image;
    }

    private resetProfilePinFlow(): void {
        this.showProfilePinModal.set(false);
        this.profilePinMode.set('validate');
        this.profilePinContext.set('change');
        this.profilePinSubmitting.set(false);
        this.profilePinError.set('');
        this.profilePinCurrent = '';
        this.profilePinNew = '';
        this.profilePinConfirm = '';
        this.showProfilePinCurrent = false;
        this.showProfilePinNew = false;
        this.showProfilePinConfirm = false;
    }

    private normalizePinValue(value: string): string {
        return value.replace(/\D/g, '').slice(0, this.pinSlotCount);
    }

    private queueProfilePinCurrentFocus(): void {
        setTimeout(() => {
            this.focusProfilePinCurrentInput();
        }, 60);
    }

    private queueProfilePinNewFocus(): void {
        setTimeout(() => {
            this.focusProfilePinNewInput();
        }, 60);
    }

    private queueProfilePinConfirmFocus(): void {
        setTimeout(() => {
            this.focusProfilePinConfirmInput();
        }, 60);
    }

    private openRefreshPinModal(): void {
        this.resetProfilePinFlow();
        this.profilePinContext.set('reauth');
        this.showProfilePinModal.set(true);
        this.queueProfilePinCurrentFocus();
    }

    private startClockTicker(): void {
        this.currentClockMs.set(Date.now());
        if (this.clockInterval) {
            clearInterval(this.clockInterval);
        }

        this.clockInterval = setInterval(() => {
            this.currentClockMs.set(Date.now());
        }, 30000);
    }

    private toMinutesOfDay(value: string): number | null {
        const [hourRaw, minuteRaw] = value.split(':');
        const hour = Number.parseInt(hourRaw ?? '', 10);
        const minute = Number.parseInt(minuteRaw ?? '', 10);

        if (!Number.isFinite(hour) || !Number.isFinite(minute)) {
            return null;
        }

        if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
            return null;
        }

        return hour * 60 + minute;
    }

    private loadDashboardSession(): void {
        this.restoreMembersOnly();
        this.loadMembers();
        this.loadDashboard();
        this.loadSessionPoints();
    }

    private shouldRequireRefreshPin(): boolean {
        if (this.isFromSelectUserNavigation()) {
            return false;
        }

        if (!this.isReloadNavigation()) {
            return false;
        }

        const roleId = this.getCurrentUserRoleId();
        return roleId === ROLE_OWNER || roleId === ROLE_ADMIN;
    }

    private getCurrentUserRoleId(): number {
        const userId = this.currentUser?.id;
        if (!userId) {
            return 0;
        }

        const storedMember = this.state.houseMembers().find((member) => member.userId === userId);
        if (storedMember) {
            return storedMember.roleId;
        }

        const loadedMember = this.members().find((member) => member.userId === userId);
        return loadedMember?.roleId ?? 0;
    }

    private isReloadNavigation(): boolean {
        if (typeof performance === 'undefined') {
            return false;
        }

        const navigationEntry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
        if (navigationEntry?.type) {
            return navigationEntry.type === 'reload';
        }

        const legacyNavigation = (performance as Performance & { navigation?: { type?: number } }).navigation;
        return legacyNavigation?.type === 1;
    }

    private isFromSelectUserNavigation(): boolean {
        const fromCurrentNavigation = this.router.getCurrentNavigation()?.extras.state?.['fromSelectUser'];
        if (fromCurrentNavigation === true) {
            return true;
        }

        const fromHistoryState = (history.state as { fromSelectUser?: unknown } | undefined)?.fromSelectUser;
        return fromHistoryState === true;
    }

    private applyUpdatedUser(updatedUser: HouseUserResponse['user']): void {
        this.state.setCurrentUser(updatedUser);
        this.houseUsers.update((members) =>
            members.map((member) =>
                member.userId === updatedUser.id
                    ? {
                        ...member,
                        user: updatedUser,
                    }
                    : member
            )
        );
        this.savingProfile.set(false);
        this.showProfileModal.set(false);
    }

    openEditModal(task: DashboardTaskInstanceResponse): void {
        if (!this.isAdmin || this.isHistoricalDate) {
            return;
        }

        this.taskForm = this.buildTaskFormFromTask(task, task.assignedTo ?? 0);
        this.taskImageFile.set(undefined);
        this.taskCroppedImage.set(undefined);
        this.cloningTask.set(false);

        this.editingTaskId.set(task.taskId);
        this.normalizeRecurrenceByDateRange();
        this.createTaskError.set('');
        this.taskFormSnapshot = JSON.stringify(this.taskForm);
        this.showCreateModal.set(true);
        this.focusTitleInput();
    }

    openCloneModal(task: DashboardTaskInstanceResponse): void {
        if (!this.isAdmin) {
            return;
        }

        const preferredUserId = this.selectedUserId() ?? task.assignedTo ?? 0;
        this.taskForm = this.buildTaskFormFromTask(task, preferredUserId);
                this.taskForm.startDate = this.todayIsoDate();
                this.taskForm.endDate = this.taskForm.startDate;
                this.taskForm.recurrenceDays = [this.toRecurrenceDay(new Date(this.taskForm.startDate + 'T12:00:00').getDay())];
        this.taskImageFile.set(undefined);
        this.taskCroppedImage.set(undefined);
        this.cloningTask.set(true);
        this.editingTaskId.set(null);
        this.normalizeRecurrenceByDateRange();
        this.createTaskError.set('');
        this.taskFormSnapshot = JSON.stringify(this.taskForm);
        this.showCreateModal.set(true);
        this.focusTitleInput();
    }

    toggleTaskSearchPopover(): void {
        if (!this.isAdmin) {
            return;
        }

        const nextState = !this.showTaskSearchPopover();
        this.showTaskSearchPopover.set(nextState);
        if (nextState) {
            setTimeout(() => {
                this.taskSearchInput?.nativeElement.focus({ preventScroll: true });
                this.taskSearchInput?.nativeElement.select();
            });
        }
        if (!nextState) {
            this.clearTaskSearch();
        }
    }

    onTaskSearchInput(): void {
        const title = this.taskSearchQuery().trim();
        this.taskSearchError.set('');

        if (this.taskSearchDebounceTimeout) {
            clearTimeout(this.taskSearchDebounceTimeout);
            this.taskSearchDebounceTimeout = undefined;
        }

        if (title.length < 3) {
            this.taskSearchResults.set([]);
            this.taskSearching.set(false);
            return;
        }

        this.taskSearchDebounceTimeout = setTimeout(() => {
            this.taskSearching.set(true);
            this.api.searchTasks(title).subscribe({
                next: (results) => {
                    if (this.taskSearchQuery().trim() !== title) {
                        return;
                    }
                    this.taskSearchResults.set(this.normalizeTaskSearchResults(results));
                    this.taskSearching.set(false);
                },
                error: () => {
                    this.taskSearchResults.set([]);
                    this.taskSearching.set(false);
                    this.taskSearchError.set('No se pudieron buscar tareas.');
                },
            });
        }, 250);
    }

    selectSearchedTaskForClone(result: TaskSearchResult): void {
        if (!result?.taskId) {
            return;
        }

        this.taskSearching.set(true);
        this.api.getTask(result.taskId).subscribe({
            next: (task) => {
                const preferredUserId = this.selectedUserId() ?? task.assignedTo ?? 0;
                this.taskForm = this.buildTaskFormFromTaskResponse(task, preferredUserId);
                this.taskForm.startDate = this.todayIsoDate();
                this.taskForm.endDate = this.taskForm.startDate;
                this.taskForm.recurrenceDays = [this.toRecurrenceDay(new Date(this.taskForm.startDate + 'T12:00:00').getDay())];
                this.taskImageFile.set(undefined);
                this.taskCroppedImage.set(undefined);
                this.cloningTask.set(true);
                this.editingTaskId.set(null);
                this.normalizeRecurrenceByDateRange();
                this.createTaskError.set('');
                this.taskFormSnapshot = JSON.stringify(this.taskForm);
        this.showCreateModal.set(true);
                this.showTaskSearchPopover.set(false);
                this.clearTaskSearch();
                this.taskSearching.set(false);
                this.focusTitleInput();
            },
            error: () => {
                this.taskSearching.set(false);
                this.openInfoModal('Error', 'No se pudo cargar la tarea para clonar.');
            },
        });
    }

    hasTaskSearchMinLength(): boolean {
        return this.taskSearchQuery().trim().length >= 3;
    }

    getTaskSearchHighlightedTitle(title: string): string {
        const safeTitle = this.escapeHtmlText(title || '');
        const query = this.taskSearchQuery().trim();
        if (!query) {
            return safeTitle;
        }

        const escapedQuery = this.escapeRegExp(query);
        if (!escapedQuery) {
            return safeTitle;
        }

        const matchRegex = new RegExp(`(${escapedQuery})`, 'gi');
        return safeTitle.replace(matchRegex, '<strong>$1</strong>');
    }

    clearTaskSearch(): void {
        if (this.taskSearchDebounceTimeout) {
            clearTimeout(this.taskSearchDebounceTimeout);
            this.taskSearchDebounceTimeout = undefined;
        }
        this.taskSearchQuery.set('');
        this.taskSearchResults.set([]);
        this.taskSearchError.set('');
        this.taskSearching.set(false);
    }

    closeTaskSearchPopover(): void {
        if (!this.showTaskSearchPopover()) {
            return;
        }

        this.showTaskSearchPopover.set(false);
        this.clearTaskSearch();
    }

    private normalizeTaskSearchResults(results: unknown): TaskSearchResult[] {
        if (!Array.isArray(results)) {
            return [];
        }

        return results
            .map((raw) => {
                if (!raw || typeof raw !== 'object') {
                    return null;
                }

                const item = raw as Record<string, unknown>;
                const rawTaskId = item['taskId'] ?? item['id'] ?? item['taskID'];
                const rawTaskTitle = item['taskTitle'] ?? item['title'] ?? item['taskName'] ?? item['name'];

                const taskId =
                    typeof rawTaskId === 'number'
                        ? rawTaskId
                        : typeof rawTaskId === 'string'
                            ? Number.parseInt(rawTaskId, 10)
                            : Number.NaN;

                if (!Number.isFinite(taskId)) {
                    return null;
                }

                const taskTitle = typeof rawTaskTitle === 'string' ? rawTaskTitle.trim() : '';
                return {
                    taskId,
                    taskTitle: taskTitle || `Tarea #${taskId}`,
                } as TaskSearchResult;
            })
            .filter((item): item is TaskSearchResult => item !== null);
    }

    private escapeRegExp(value: string): string {
        return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    private escapeHtmlText(value: string): string {
        return value
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    private taskFormSnapshot = '';
    closeCreateModal(): void {
        if (this.creatingTask() || this.showAlertModal()) return;
        if (JSON.stringify(this.taskForm) !== this.taskFormSnapshot || this.taskImageFile() || this.taskCroppedImage()) {
            if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) document.activeElement.blur();
            this.openConfirmModal({title: '¿Descartar actividad?', message: 'Tienes cambios sin guardar. Si sales ahora, perderás el avance de esta actividad.', confirmText: 'Descartar cambios', cancelText: 'Seguir editando', onConfirm: () => this.discardTaskEditor()});
            return;
        }
        this.discardTaskEditor();
    }

    private discardTaskEditor(): void {
        this.showCreateModal.set(false);
        this.creatingTask.set(false);
        this.createTaskError.set('');
        this.editingTaskId.set(null);
        this.cloningTask.set(false);
        this.taskColorPickerOpen = false;
        this.taskImageFile.set(undefined);
        this.taskCroppedImage.set(undefined);
    }

    submitTask(): void {
        if (!this.isAdmin) {
            this.createTaskError.set('Solo admin o owner pueden crear/editar tareas.');
            return;
        }

        if (!this.taskForm.title.trim()) {
            this.createTaskError.set('El título de la tarea es obligatorio.');
            return;
        }

        if (!this.editingTaskId() && (!this.taskForm.startDate || !this.taskForm.endDate || this.taskForm.startDate < this.todayIsoDate() || this.taskForm.endDate < this.todayIsoDate())) {
            this.createTaskError.set('Las fechas de actividad deben ser de hoy en adelante.');
            return;
        }

        if (this.taskForm.startDate && this.taskForm.endDate && this.taskForm.endDate < this.taskForm.startDate) {
            this.createTaskError.set('La fecha fin no puede ser menor a la fecha inicio.');
            return;
        }

        if ((this.taskForm.recurrenceDays?.length ?? 0) === 0) {
            this.createTaskError.set('Selecciona al menos un día recurrente.');
            return;
        }

        this.creatingTask.set(true);
        this.createTaskError.set('');

        const editingTaskId = this.editingTaskId();
        const request$ = editingTaskId
            ? this.api.updateTask(editingTaskId, this.buildUpdatePayload())
            : this.api.createTask({ ...this.taskForm, priority: 1, color: undefined });

        request$.subscribe({
            next: () => {
                this.creatingTask.set(false);
                this.showCreateModal.set(false);
                this.editingTaskId.set(null);
                this.cloningTask.set(false);
                this.skipNextDashboardAutoScroll = true;
                this.suppressAutoScrollLoadsRemaining = 2;
                this.loadDashboard();
            },
            error: () => {
                this.creatingTask.set(false);
                this.createTaskError.set(
                    editingTaskId
                        ? 'No se pudo actualizar la tarea. Intenta de nuevo.'
                        : 'No se pudo crear la tarea. Intenta de nuevo.'
                );
            },
        });
    }

    onGalleryImageSelected(event: Event): void {
        const input = event.target as HTMLInputElement;
        const file = input.files?.[0];
        if (!file) return;

        try {
            this.taskImageFile.set(file);
            this.taskCroppedImage.set(undefined);
            this.taskForm.image = undefined;
            this.createTaskError.set('');
        } catch {
            this.createTaskError.set('No se pudo procesar la imagen seleccionada.');
        } finally {
            input.value = '';
        }
    }

    onCameraImageSelected(event: Event): void {
        const input = event.target as HTMLInputElement;
        const file = input.files?.[0];
        if (!file) return;

        try {
            this.taskImageFile.set(file);
            this.taskCroppedImage.set(undefined);
            this.taskForm.image = undefined;
            this.createTaskError.set('');
        } catch {
            this.createTaskError.set('No se pudo procesar la foto de la cámara.');
        } finally {
            input.value = '';
        }
    }

    onTaskImageCropped(event: ImageCroppedEvent): void {
        const blobSource = event.blob ?? null;
        if (!blobSource) {
            return;
        }

        const reader = new FileReader();
        reader.onload = () => {
            const rawB64 = reader.result as string;
            const img = new Image();
            img.onload = () => {
                const maxSize = 1280;
                let { width, height } = img;
                if (width > maxSize || height > maxSize) {
                    const ratio = Math.min(maxSize / width, maxSize / height);
                    width = Math.round(width * ratio);
                    height = Math.round(height * ratio);
                }

                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    this.taskCroppedImage.set(rawB64);
                    this.taskForm.image = rawB64;
                    return;
                }

                ctx.drawImage(img, 0, 0, width, height);
                const compressed = canvas.toDataURL('image/jpeg', 0.82);
                this.taskCroppedImage.set(compressed);
                this.taskForm.image = compressed;
            };

            img.onerror = () => {
                this.taskCroppedImage.set(rawB64);
                this.taskForm.image = rawB64;
            };

            img.src = rawB64;
        };

        reader.readAsDataURL(blobSource);
    }

    onTaskImageLoadFailed(): void {
        this.taskImageFile.set(undefined);
        this.taskCroppedImage.set(undefined);
        this.createTaskError.set('No se pudo cargar la imagen para recortarla.');
    }

    clearSelectedImage(): void {
        this.taskForm.image = undefined;
        this.taskImageFile.set(undefined);
        this.taskCroppedImage.set(undefined);
    }

    onCustomTaskColorChanged(color: string): void {
        if (!color?.trim()) {
            return;
        }
        this.taskForm.color = color.trim();
    }

    onCustomTaskColorAccepted(color: string): void {
        this.onCustomTaskColorChanged(color);
        this.taskColorPickerOpen = false;
    }

    onCustomTaskColorCanceled(): void {
        this.taskColorPickerOpen = false;
    }

    toggleRecurrenceDay(day: RecurrenceDay): void {
        if (!this.isRecurrenceDayEnabled(day)) {
            return;
        }

        const current = [...(this.taskForm.recurrenceDays ?? [])];
        const index = current.indexOf(day);

        if (index >= 0) {
            current.splice(index, 1);
        } else {
            current.push(day);
        }

        this.taskForm.recurrenceDays = current;
    }

    isRecurrenceDaySelected(day: RecurrenceDay): boolean {
        return !!this.taskForm.recurrenceDays?.includes(day);
    }

    rangeMonth = new Date();
    rangePickingEnd = false;

    openRangeCalendar(): void {
        this.rangeMonth = new Date((this.taskForm.startDate || this.todayIsoDate()) + 'T12:00:00');
        this.rangePickingEnd = false;
    }

    get canMoveRangeMonthBack(): boolean {
        const today = new Date(this.todayIsoDate() + 'T12:00:00');
        return this.rangeMonth.getFullYear() * 12 + this.rangeMonth.getMonth() > today.getFullYear() * 12 + today.getMonth();
    }

    moveRangeMonth(delta: number): void {
        if (delta < 0 && !this.canMoveRangeMonthBack) return;
        this.rangeMonth = new Date(this.rangeMonth.getFullYear(), this.rangeMonth.getMonth() + delta, 1, 12);
    }

    get rangeMonthLabel(): string {
        return this.rangeMonth.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
    }

    get rangeCalendarDays(): (string | null)[] {
        const y = this.rangeMonth.getFullYear(), m = this.rangeMonth.getMonth();
        const offset = new Date(y, m, 1).getDay();
        const days: (string | null)[] = Array(offset).fill(null);
        for (let d = 1; d <= new Date(y, m + 1, 0).getDate(); d++) {
            days.push(`${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
        }
        return days;
    }

    selectRangeDay(day: string, panel: HTMLDetailsElement): void {
        if (day < this.getMinTaskStartDate()) return;
        if (!this.rangePickingEnd) {
            this.taskForm.startDate = day;
            this.taskForm.endDate = day;
            this.rangePickingEnd = true;
        } else {
            const start = this.taskForm.startDate || day;
            this.taskForm.startDate = day < start ? day : start;
            this.taskForm.endDate = day < start ? start : day;
            this.rangePickingEnd = false;
            panel.open = false;
        }
        this.onDateRangeChanged();
    }

    onDateRangeChanged(): void {
        this.createTaskError.set('');

        const today = this.todayIsoDate();

        if (!this.taskForm.startDate) {
            this.taskForm.startDate = today;
        }

        if (this.taskForm.startDate < today) {
            this.taskForm.startDate = today;
        }

        if (this.taskForm.endDate && this.taskForm.endDate < today) {
            this.taskForm.endDate = today;
        }

        if (!this.taskForm.endDate || this.taskForm.endDate < this.taskForm.startDate) {
            this.taskForm.endDate = this.taskForm.startDate;
        }

        this.normalizeRecurrenceByDateRange();
    }

    isRecurrenceDayEnabled(day: RecurrenceDay): boolean {
        return this.getAllowedRecurrenceDays().includes(day);
    }

    getAllowedRangeDaysCount(): number {
        const start = this.taskForm.startDate;
        const end = this.taskForm.endDate;

        if (!start || !end) {
            return 1;
        }

        const startDate = new Date(`${start}T00:00:00`);
        const endDate = new Date(`${end}T00:00:00`);
        const diffMs = endDate.getTime() - startDate.getTime();

        if (Number.isNaN(diffMs) || diffMs < 0) {
            return 1;
        }

        return Math.min(7, Math.floor(diffMs / 86400000) + 1);
    }

    getMinTaskStartDate(): string {
        return this.todayIsoDate();
    }

    getMinTaskEndDate(): string {
        const today = this.todayIsoDate();
        const start = this.taskForm.startDate || today;
        return start > today ? start : today;
    }

    getAssignedUserLabel(userId: number): string {
        if (!userId) return 'Sin asignar';
        const member = this.houseUsers().find((item) => item.userId === userId);
        return member ? member.user.username : `ID: ${userId}`;
    }

    shouldShowAssignedUser(): boolean {
        return this.isAdmin && this.selectedUserId() === null;
    }

    getCurrentUsername(): string {
        return this.currentUser?.username || 'usuario';
    }

    getCurrentUserRoleLabel(): string {
        return roleName(this.userRole);
    }

    getCurrentSessionLabel(): string {
        const username = this.currentUser?.username;
        return username ? `@${username}` : 'Sin usuario';
    }

    getCurrentHeaderIdentity(): string {
        const username = this.currentUser?.username?.trim() || 'usuario';
        const houseName = this.currentHouse?.name?.trim() || 'casa';
        return `${username}@${houseName}`;
    }

    getCurrentTimeAmPm(): string {
        const now = new Date(this.currentClockMs());
        return now.toLocaleTimeString('es-MX', {
            hour: 'numeric',
            minute: '2-digit',
            hour12: true,
        });
    }

    getTodayPoints(): number {
        return this.animatedTodayPoints();
    }

    getMonthPoints(): number {
        return this.animatedMonthPoints();
    }

    get isHistoricalDate(): boolean {
        return this.formatDashboardRequestDate(this.selectedDate()) < this.formatDashboardRequestDate(new Date());
    }

    get showDailyProgress(): boolean {
        return this.tasks.length > 0;
    }

    get isFutureDate(): boolean {
        return this.formatDashboardRequestDate(this.selectedDate()) > this.formatDashboardRequestDate(new Date());
    }

    canCompleteTask(task: DashboardTaskInstanceResponse): boolean {
        if (this.isHistoricalDate || this.isFutureDate) return false;
        const currentUserId = this.currentUser?.id;
        return !!currentUserId && ((this.isAdmin && task.completed) || (!!task.assignedTo && task.assignedTo === currentUserId));
    }

    isEditingTask(): boolean {
        return this.editingTaskId() !== null;
    }

    toggleTaskComplete(task: DashboardTaskInstanceResponse, impact?: { x: number; y: number }): void {
        if (!this.canCompleteTask(task)) {
            return;
        }

        if (this.isTaskLoading(task.id)) {
            return;
        }

        this.setTaskLoading(task.id, true);

        const request$ = task.completed
            ? this.api.uncompleteTaskInstance(task.id)
            : this.api.completeTaskInstance(task.id, { userId: this.currentUser?.id ?? task.assignedTo ?? 0 });

        request$.subscribe({
            next: () => {
                const refreshAfterCelebration = (shatteredCard?: HTMLElement) => {
                    const before = new Map<string, number>();
                    if (!task.completed && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                        document.querySelectorAll<HTMLElement>('.task-card[id]').forEach(card => before.set(card.id, card.getBoundingClientRect().top));
                    }
                    const current = this.dashboard();
                    const existing = current?.todayInstances.find(item => item.id === task.id);
                    if (current && existing && existing.completed === task.completed) {
                        const delta = task.completed ? -1 : 1;
                        const updated = {
                            ...current,
                            pendingTasks: Math.max(0, current.pendingTasks - delta),
                            completedTasks: Math.max(0, current.completedTasks + delta),
                            todayInstances: current.todayInstances.map(item => item.id === task.id ? {
                                ...item, completed: !task.completed,
                                completedAt: task.completed ? undefined : new Date().toISOString()
                            } : item)
                        };
                        this.dashboard.set(updated);
                        this.updateAllCompletedStatusAndCelebrate(updated, current.userId, false);
                    }
                    this.setTaskLoading(task.id, false);
                    this.cdr.detectChanges();
                    shatteredCard?.style.removeProperty('opacity');
                    const animations: Animation[] = [];
                    document.querySelectorAll<HTMLElement>('.task-card[id]').forEach(card => {
                        const previous = before.get(card.id);
                        if (previous === undefined) return;
                        const delta = previous - card.getBoundingClientRect().top;
                        if (Math.abs(delta) > 1) animations.push(card.animate([{ transform: `translateY(${delta}px)` }, { transform: 'translateY(0)' }], { duration: 320, easing: 'cubic-bezier(.2,.75,.25,1)' }));
                    });
                    if (!task.completed) void Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
                        if (this.boardMode) this.scrollBoardColumns(task.assignedTo ?? 0);
                        else this.scrollToRelevantSlot();
                    });
                    this.loadSessionPoints();
                };
                if (!task.completed) {
                    if (this.taskInstructions()?.id === task.id) this.closeTaskInstructions();
                    const card = document.getElementById('task-' + task.id);
                    if (!card) { refreshAfterCelebration(); return; }
                    const animation = shatterGlass(card, impact);
                    this.activeShatters.add(animation.cancel);
                    void animation.finished.then(() => {
                        if (!this.activeShatters.delete(animation.cancel)) return;
                        refreshAfterCelebration(card);
                    });
                } else {
                    refreshAfterCelebration();
                }
            },
            error: () => {
                this.setTaskLoading(task.id, false);
                this.openInfoModal('Error', 'No se pudo actualizar el estado de la actividad.');
            },
        });
    }

    deleteTask(task: DashboardTaskInstanceResponse): void {
        const taskId = task.taskId ?? task.id;
        if (!this.isAdmin || this.isHistoricalDate || !taskId || this.isTaskDeleting(taskId)) {
            return;
        }

        this.openConfirmModal({
            title: 'Eliminar tarea',
            message: `¿Eliminar la tarea "${task.title}"?`,
            confirmText: 'Eliminar',
            cancelText: 'Cancelar',
            onConfirm: () => {
                this.setTaskDeleting(taskId, true);
                this.api.deleteTask(taskId).subscribe({
                    next: () => {
                        this.setTaskDeleting(taskId, false);
                        this.loadDashboard();
                        this.loadSessionPoints();
                    },
                    error: () => {
                        this.setTaskDeleting(taskId, false);
                        this.openInfoModal('Error', 'No se pudo eliminar la tarea. Intenta de nuevo.');
                    },
                });
            },
        });
    }

    isTaskLoading(taskId: number): boolean {
        return !!this.completingTaskIds()[taskId];
    }

    isTaskDeleting(taskId: number): boolean {
        return !!this.deletingTaskIds()[taskId];
    }

    getTaskBackgroundColor(task: DashboardTaskInstanceResponse): { backgroundColor: string } {
        return { backgroundColor: task.color || '#ede9fe' };
    }

    getAllCompletedMessage(): string {
        return '¡Excelente trabajo! Completaste todas las tareas de este día.';
    }

    getFormattedTaskTime(task: DashboardTaskInstanceResponse): string {
        const startTime = task.startTime;
        if (!startTime) {
            return '—';
        }

        const durationMinutes = task.durationMinutes ?? 0;
        if (durationMinutes <= 0) {
            return startTime.slice(0, 5);
        }

        const startMinutes = this.toMinutesOfDay(startTime);
        if (startMinutes === null) {
            return startTime.slice(0, 5);
        }

        const minutesInDay = 24 * 60;
        const endMinutes = (startMinutes + durationMinutes) % minutesInDay;
        const endHour = Math.floor(endMinutes / 60);
        const endMinute = endMinutes % 60;
        const endTime = `${String(endHour).padStart(2, '0')}:${String(endMinute).padStart(2, '0')}`;

        return `${startTime.slice(0, 5)} – ${endTime}`;
    }

    shouldShowTaskProgress(task: DashboardTaskInstanceResponse): boolean {
        if (task.completed) {
            return false;
        }

        if (!this.isSelectedDateToday()) {
            return false;
        }

        const duration = task.durationMinutes ?? 0;
        if (!task.startTime || duration <= 0) {
            return false;
        }

        const now = new Date(this.currentClockMs());
        const startMinutes = this.toMinutesOfDay(task.startTime);
        if (startMinutes === null) {
            return false;
        }

        return Math.floor(startMinutes / 60) <= now.getHours();
    }

    getTaskProgressPercent(task: DashboardTaskInstanceResponse): number {
        if (task.completed) {
            return 100;
        }

        const duration = task.durationMinutes ?? 0;
        if (!task.startTime || duration <= 0) {
            return 0;
        }

        const startMinutes = this.toMinutesOfDay(task.startTime);
        if (startMinutes === null) {
            return 0;
        }

        const now = new Date(this.currentClockMs());
        const nowMinutes = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
        const elapsed = nowMinutes - startMinutes;
        const percent = (elapsed / duration) * 100;

        return Math.max(0, Math.min(100, percent));
    }

    getTaskProgressText(task: DashboardTaskInstanceResponse): string {
        const duration = task.durationMinutes ?? 0;
        if (!task.startTime || duration <= 0) {
            return '';
        }

        if (task.completed) {
            return `${duration}m / ${duration}m · faltan 0m`;
        }

        const startMinutes = this.toMinutesOfDay(task.startTime);
        if (startMinutes === null) {
            return '';
        }

        const now = new Date(this.currentClockMs());
        const nowMinutes = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
        const elapsed = Math.max(0, Math.min(duration, Math.floor(nowMinutes - startMinutes)));
        const remaining = Math.max(0, duration - elapsed);

        return `${elapsed}m / ${duration}m · faltan ${remaining}m`;
    }

    getTaskProgressColorClass(task: DashboardTaskInstanceResponse): string {
        const startMinutes = this.toMinutesOfDay(task.startTime ?? '');
        if (startMinutes !== null) {
            const now = new Date(this.currentClockMs());
            if (Math.floor(startMinutes / 60) < now.getHours()) {
                return 'task-progress-fill--red';
            }
        }

        const pct = this.getTaskProgressPercent(task);
        if (pct >= 80) return 'task-progress-fill--red';
        if (pct >= 50) return 'task-progress-fill--yellow';
        return 'task-progress-fill--green';
    }

    logout(): void {
        this.state.setCurrentUser(null);
        this.router.navigate(['/onboarding/select-user'], { replaceUrl: true });
    }

    formatDate(date: Date): string {
        const days = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
        const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
        const dayName = days[date.getDay()];
        const day = date.getDate();
        const monthName = months[date.getMonth()];
        return `${dayName} ${day} de ${monthName}`;
    }

    trackByHour(_: number, slot: TimeSlot): number {
        return slot.hour;
    }

    isCurrentHour(hour: number): boolean {
        const now = new Date(this.currentClockMs());
        return this.isSelectedDateToday() && now.getHours() === hour;
    }

    isPastHourWithPendingTasks(slot: TimeSlot): boolean {
        if (!this.isSelectedDateToday()) {
            return false;
        }

        const now = new Date(this.currentClockMs());
        const currentHour = now.getHours();
        if (slot.hour >= currentHour) {
            return false;
        }

        return slot.tasks.some((task) => !task.completed);
    }

    trackByTask(_: number, task: DashboardTaskInstanceResponse): number {
        return task.id;
    }

    trackByHouseUser(_: number, member: HouseUserResponse): number {
        return member.id;
    }

    closeAlertModal(): void {
        this.showAlertModal.set(false);
        this.alertModalAction = null;
    }

    closeTaskMenus(event?: Event): void {
        if (!event) {
            this.compactFilterOpen.set(false);
            this.taskActionTarget.set(null);
        }
    }

    onEscapeKey(): void {
        if (typeof document !== 'undefined' && document.querySelector('app-glass-popover :popover-open')) return;
        if (this.dashboardCalendarOpen()) { this.dashboardCalendarOpen.set(false); return; }
        this.closeTaskMenus();
        if (this.taskInstructions()) {
            this.closeTaskInstructions();
            return;
        }

        if (this.showAlertModal()) {
            this.closeAlertModal();
            return;
        }

        if (this.showProfilePinModal()) {
            this.closeProfilePinModal();
            return;
        }

        if (this.showProfileModal()) {
            this.closeProfileModal();
            return;
        }

        if (this.showCreateUserForm()) {
            if (!this.creatingNewUser()) this.closeCreateUserForm();
            return;
        }

        if (this.showMembersModal()) {
            this.closeMembersModal();
            return;
        }

        if (this.showTaskSearchPopover()) {
            this.closeTaskSearchPopover();
            return;
        }

        if (this.showCreateModal()) {
            this.closeCreateModal();
        }
    }

    onNavigationGesture(_event: PopStateEvent): void {
        if (this.taskInstructions()) {
            this.closeTaskInstructions();
            this.restoreGestureNavigationGuard();
            return;
        }

        if (this.closeTopMostModalForGesture()) {
            this.restoreGestureNavigationGuard();
            return;
        }

        if (!this.isAtScrollTop()) {
            this.scrollToTop();
            this.restoreGestureNavigationGuard();
            return;
        }

        this.router.navigate(['/onboarding/select-user'], { replaceUrl: true });
    }

    confirmAlertModal(): void {
        const action = this.alertModalAction;
        this.closeAlertModal();
        action?.();
    }

    private setTaskLoading(taskId: number, loading: boolean): void {
        const current = { ...this.completingTaskIds() };
        if (loading) {
            current[taskId] = true;
        } else {
            delete current[taskId];
        }
        this.completingTaskIds.set(current);
    }

    private setTaskDeleting(taskId: number, loading: boolean): void {
        const current = { ...this.deletingTaskIds() };
        if (loading) {
            current[taskId] = true;
        } else {
            delete current[taskId];
        }
        this.deletingTaskIds.set(current);
    }

    private closeTopMostModalForGesture(): boolean {
        if (this.showAlertModal()) {
            this.closeAlertModal();
            return true;
        }

        if (this.showProfilePinModal()) {
            this.resetProfilePinFlow();
            return true;
        }

        if (this.showProfileModal()) {
            this.closeProfileModal();
            return true;
        }

        if (this.showCreateUserForm()) {
            if (!this.creatingNewUser()) this.closeCreateUserForm();
            return true;
        }

        if (this.showMembersModal()) {
            this.closeMembersModal();
            return true;
        }

        if (this.showTaskSearchPopover()) {
            this.closeTaskSearchPopover();
            return true;
        }

        if (this.showCreateModal()) {
            this.closeCreateModal();
            return true;
        }

        return false;
    }

    private initGestureNavigationGuard(): void {
        if (typeof window === 'undefined' || typeof history === 'undefined') {
            return;
        }

        const currentState = (history.state as Record<string, unknown> | null) ?? {};
        if (currentState[this.gestureGuardStateKey] === true) {
            return;
        }

        history.pushState({ ...currentState, [this.gestureGuardStateKey]: true }, '', this.router.url);
    }

    private restoreGestureNavigationGuard(): void {
        if (typeof window === 'undefined' || typeof history === 'undefined') {
            return;
        }

        const currentState = (history.state as Record<string, unknown> | null) ?? {};
        history.pushState({ ...currentState, [this.gestureGuardStateKey]: true }, '', this.router.url);
    }

    private animatePointsCounters(targetToday: number, targetMonth: number): void {
        if (this.todayPointsRaf) {
            cancelAnimationFrame(this.todayPointsRaf);
        }
        if (this.monthPointsRaf) {
            cancelAnimationFrame(this.monthPointsRaf);
        }

        this.todayPointsRaf = this.animateCounter(
            this.animatedTodayPoints(),
            targetToday,
            620,
            (value) => this.animatedTodayPoints.set(value)
        );

        this.monthPointsRaf = this.animateCounter(
            this.animatedMonthPoints(),
            targetMonth,
            760,
            (value) => this.animatedMonthPoints.set(value)
        );
    }

    private animateCounter(
        from: number,
        to: number,
        durationMs: number,
        onValue: (value: number) => void
    ): number | undefined {
        if (from === to) {
            onValue(to);
            return undefined;
        }

        const start = performance.now();
        const delta = to - from;

        const step = (now: number): void => {
            const progress = Math.min(1, (now - start) / durationMs);
            const eased = 1 - Math.pow(1 - progress, 3);
            const current = Math.round(from + delta * eased);
            onValue(current);

            if (progress < 1) {
                requestAnimationFrame(step);
            } else {
                onValue(to);
            }
        };

        return requestAnimationFrame(step);
    }

    private formatHour(hour: number): string {
        return `${String(hour).padStart(2, '0')}:00`;
    }

    private getAllowedRecurrenceDays(): RecurrenceDay[] {
        const count = this.getAllowedRangeDaysCount();
        if (count >= 7) {
            return [...this.recurrenceDays];
        }

        const start = this.taskForm.startDate || this.todayIsoDate();
        const startDate = new Date(`${start}T00:00:00`);
        const startDayCode = this.toRecurrenceDay(startDate.getDay());
        const startIndex = this.recurrenceDays.indexOf(startDayCode);

        if (startIndex < 0) {
            return [this.recurrenceDays[0]];
        }

        const allowed: RecurrenceDay[] = [];
        for (let i = 0; i < count; i++) {
            allowed.push(this.recurrenceDays[(startIndex + i) % 7]);
        }
        return allowed;
    }

    private normalizeRecurrenceByDateRange(): void {
        const allowed = this.getAllowedRecurrenceDays();
        const current = this.taskForm.recurrenceDays ?? [];
        const filtered = current.filter((day): day is RecurrenceDay => allowed.includes(day));

        this.taskForm.recurrenceDays = filtered.length > 0 ? filtered : [allowed[0]];
    }

    private focusTitleInput(): void {
        setTimeout(() => {
            this.titleInput?.nativeElement.focus();
        }, 0);
    }

    private todayIsoDate(): string {
        return this.toIsoDate(new Date());
    }

    private toRecurrenceDay(jsDay: number): RecurrenceDay {
        const map: RecurrenceDay[] = ['DOM', 'LUN', 'MAR', 'MIE', 'JUE', 'VIE', 'SAB'];
        return map[jsDay] ?? 'LUN';
    }

    private buildUpdatePayload(): UpdateTaskRequest {
        return {
            title: this.taskForm.title,
            description: this.taskForm.description,
            startDate: this.taskForm.startDate,
            endDate: this.taskForm.endDate,
            startTime: this.taskForm.startTime,
            durationMinutes: this.taskForm.durationMinutes,
            recurrenceDays: this.taskForm.recurrenceDays,
            pointsReward: this.taskForm.pointsReward,
            priority: this.taskForm.priority,
            color: this.taskForm.color,
            userId: this.taskForm.userId,
            image: this.taskForm.image,
        };
    }

    private buildTaskFormFromTask(task: DashboardTaskInstanceResponse, userId: number): CreateTaskRequest {
        const house = this.currentHouse;
        const recurrence = (task.recurrenceDays ?? []).filter((day): day is RecurrenceDay =>
            this.recurrenceDays.includes(day as RecurrenceDay)
        );

        return {
            houseId: house?.id ?? 0,
            title: task.title,
            description: task.description || '',
            startDate: task.startDate || this.todayIsoDate(),
            endDate: task.endDate || task.startDate || this.todayIsoDate(),
            startTime: task.startTime || '08:00',
            durationMinutes: task.durationMinutes ?? 30,
            recurrenceDays: recurrence,
            pointsReward: task.pointsReward ?? 10,
            priority: task.priority ?? 2,
            color: task.color,
            userId,
            image: task.image,
        };
    }

    private buildTaskFormFromTaskResponse(task: TaskResponse, userId: number): CreateTaskRequest {
        const house = this.currentHouse;
        const recurrence = (task.recurrenceDays ?? []).filter((day): day is RecurrenceDay =>
            this.recurrenceDays.includes(day as RecurrenceDay)
        );

        return {
            houseId: house?.id ?? task.houseId ?? 0,
            title: task.title,
            description: task.description || '',
            startDate: task.startDate || this.todayIsoDate(),
            endDate: task.endDate || task.startDate || this.todayIsoDate(),
            startTime: task.startTime || '08:00',
            durationMinutes: task.durationMinutes ?? 30,
            recurrenceDays: recurrence,
            pointsReward: task.pointsReward ?? 10,
            priority: task.priority ?? 2,
            color: task.color,
            userId,
            image: task.image,
        };
    }

    private fileToBase64(file: File): Promise<string> {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error('No se pudo convertir la imagen a base64'));
            reader.readAsDataURL(file);
        });
    }

    private compressImageToBase64(file: File): Promise<string> {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();

            reader.onload = () => {
                const img = new Image();
                img.onload = () => {
                    const maxWidth = 1280;
                    const maxHeight = 1280;

                    let { width, height } = img;

                    if (width > maxWidth || height > maxHeight) {
                        const ratio = Math.min(maxWidth / width, maxHeight / height);
                        width = Math.round(width * ratio);
                        height = Math.round(height * ratio);
                    }

                    const canvas = document.createElement('canvas');
                    canvas.width = width;
                    canvas.height = height;

                    const context = canvas.getContext('2d');
                    if (!context) {
                        reject(new Error('No se pudo comprimir la imagen'));
                        return;
                    }

                    context.drawImage(img, 0, 0, width, height);
                    resolve(canvas.toDataURL('image/jpeg', 0.72));
                };

                img.onerror = () => reject(new Error('No se pudo leer la imagen de cámara'));
                img.src = String(reader.result);
            };

            reader.onerror = () => reject(new Error('No se pudo cargar la imagen de cámara'));
            reader.readAsDataURL(file);
        });
    }

    private getDefaultTaskForm(): CreateTaskRequest {
        const house = this.currentHouse;
        const next = new Date();
        next.setMinutes((Math.floor(next.getMinutes() / 30) + 1) * 30, 0, 0);
        const today = this.toIsoDate(next);
        const todayDay = this.toRecurrenceDay(next.getDay());
        const startTime = `${String(next.getHours()).padStart(2, '0')}:${String(next.getMinutes()).padStart(2, '0')}`;

        return {
            houseId: house?.id ?? 0,
            title: '',
            description: '',
            startDate: today,
            endDate: today,
            startTime,
            durationMinutes: 30,
            recurrenceDays: [todayDay],
            pointsReward: 10,
            priority: 1,
            userId: this.isAdmin ? this.selectedUserId() ?? 0 : this.currentUser?.id ?? 0,
        };
    }

    // ======= Member Management Methods =======

    openMembersModal(): void {
        if (!this.isOwner) {
            return;
        }
        this.searchQuery.set('');
        this.searchResults.set([]);
        this.updatingMemberId.set(null);
        this.managingRoleId.set(null);
        this.showMembersModal.set(true);
    }

    closeMembersModal(): void {
        if (this.creatingNewUser()) return;
        this.closeCreateUserForm();
        this.showMembersModal.set(false);
        this.searchQuery.set('');
        this.searchResults.set([]);
        this.updatingMemberId.set(null);
        this.managingRoleId.set(null);
    }

    searchUsersToAdd(): void {
        const username = this.searchQuery().replace(/\s+/g, '').trim();
        if (!username || username.length < 3) {
            this.searchResults.set([]);
            this.searching.set(false);
            return;
        }

        this.searching.set(true);
        this.api.searchUsers(username).subscribe({
            next: (users) => {
                const existingUserIds = this.houseUsers().map((hu) => hu.userId);
                this.searchResults.set(users.filter((u) => !existingUserIds.includes(u.id)));
                this.searching.set(false);
            },
            error: () => {
                this.searchResults.set([]);
                this.searching.set(false);
            },
        });
    }

    hasSearchMinLength(): boolean {
        return this.searchQuery().replace(/\s+/g, '').trim().length >= 3;
    }

    addUserToHouse(userId: number, roleId: number): void {
        const house = this.currentHouse;
        if (!house) return;

        this.api.addMember(house.id, { userId, roleId }).subscribe({
            next: () => {
                this.loadMembers();
                this.searchQuery.set('');
                this.searchResults.set([]);
            },
            error: () => {
                this.openInfoModal('Error', 'No se pudo agregar el usuario. Intenta de nuevo.');
            },
        });
    }

    startEditingMemberRole(memberId: number, currentRoleId: number): void {
        this.updatingMemberId.set(memberId);
        this.managingRoleId.set(currentRoleId);
    }

    cancelEditingMember(): void {
        this.updatingMemberId.set(null);
        this.managingRoleId.set(null);
    }

    updateMemberRole(houseId: number, userId: number): void {
        const newRoleId = this.managingRoleId();
        if (!newRoleId || newRoleId === 0) return;

        this.api.updateMemberRole(houseId, userId, { roleId: newRoleId }).subscribe({
            next: () => {
                this.loadMembers();
                this.updatingMemberId.set(null);
                this.managingRoleId.set(null);
            },
            error: () => {
                this.openInfoModal('Error', 'No se pudo actualizar el rol. Intenta de nuevo.');
            },
        });
    }

    removeMember(houseId: number, userId: number): void {
        const user = this.houseUsers().find((hu) => hu.userId === userId);
        if (!user) return;

        this.openConfirmModal({
            title: 'Eliminar usuario',
            message: `¿Estás seguro de que quieres eliminar a @${user.user.username}?`,
            confirmText: 'Eliminar',
            cancelText: 'Cancelar',
            onConfirm: () => {
                this.api.deleteMember(houseId, userId).subscribe({
                    next: () => {
                        this.loadMembers();
                    },
                    error: () => {
                        this.openInfoModal('Error', 'No se pudo eliminar el usuario. Intenta de nuevo.');
                    },
                });
            },
        });
    }

    getRoleLabel(roleId: number): string {
        return roleName(roleId);
    }

    // ======= Create New User Methods =======

    openCreateUserForm(): void {
        this.resetNewUserForm();
        this.createUserError.set('');
        this.showCreateUserForm.set(true);
    }

    closeCreateUserForm(): void {
        this.showCreateUserForm.set(false);
        this.resetNewUserForm();
        this.createUserError.set('');
    }

    resetNewUserForm(): void {
        this.newUserForm.set({
            name: '',
            email: '',
            username: '',
            roleForNewHouse: 3,
        });
    }

    submitNewUser(): void {
        const form = this.newUserForm();

        // Validaciones
        if (!form.name.trim()) {
            this.createUserError.set('El nombre es obligatorio.');
            return;
        }

        if (!form.email.trim() || !this.isValidEmail(form.email)) {
            this.createUserError.set('Email inválido.');
            return;
        }

        if (!form.username.trim()) {
            this.createUserError.set('El nombre de usuario es obligatorio.');
            return;
        }

        if (form.username.length < 3) {
            this.createUserError.set('El nombre de usuario debe tener al menos 3 caracteres.');
            return;
        }

        this.creatingNewUser.set(true);
        this.createUserError.set('');

        const createUserRequest: CreateUserRequest = {
            name: form.name.trim(),
            email: form.email.trim(),
            username: form.username.trim(),
        };

        this.api.createUser(createUserRequest).subscribe({
            next: (newUser) => {
                this.creatingNewUser.set(false);
                this.addUserToHouse(newUser.id, form.roleForNewHouse);
                this.closeCreateUserForm();
            },
            error: (err) => {
                this.creatingNewUser.set(false);
                const errorMessage = err?.error?.message || 'No se pudo crear el usuario. Intenta de nuevo.';
                this.createUserError.set(errorMessage);
            },
        });
    }

    private isValidEmail(email: string): boolean {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    }

    private openInfoModal(title: string, message: string): void {
        this.alertModalTitle.set(title);
        this.alertModalMessage.set(message);
        this.alertModalConfirmOnly.set(true);
        this.alertModalConfirmText.set('Aceptar');
        this.alertModalCancelText.set('');
        this.alertModalAction = null;
        this.showAlertModal.set(true);
    }

    private openConfirmModal(config: {
        title: string;
        message: string;
        confirmText?: string;
        cancelText?: string;
        onConfirm: () => void;
    }): void {
        this.alertModalTitle.set(config.title);
        this.alertModalMessage.set(config.message);
        this.alertModalConfirmOnly.set(false);
        this.alertModalConfirmText.set(config.confirmText ?? 'Confirmar');
        this.alertModalCancelText.set(config.cancelText ?? 'Cancelar');
        this.alertModalAction = config.onConfirm;
        this.showAlertModal.set(true);
    }

    get colors(): string[] {
        return ['#ede9fe', '#dbeafe', '#dcfce7', '#fef3c7', '#fed7aa', '#fee2e2', '#f3e8ff'];
    }


    closeTaskInstructions(): void {

        this.taskInstructions.set(null);
    }

    scrollToRelevantSlot(): void {
        if (this.boardMode) { this.scrollBoardColumns(); return; }
        if (this.isHistoricalDate || this.isFutureDate) return;

        const now = new Date();
        const nowMinutes = now.getHours() * 60 + now.getMinutes();
        const pending = this.timeSlots.flatMap(slot => slot.tasks)
            .filter(task => !task.completed)
            .map(task => ({ task, minutes: this.toMinutesOfDay(task.startTime ?? '') }))
            .filter(entry => entry.minutes !== null && entry.minutes <= nowMinutes)
            .sort((a, b) => (a.minutes ?? 0) - (b.minutes ?? 0));

        const earliest = pending[0]?.task;
        if (earliest) {
            const el = document.getElementById(`task-${earliest.id}`);
            if (el) {
                const top = el.getBoundingClientRect().top + window.scrollY
                    - this.getStickyOffset() - this.getAutoScrollViewportOffset();
                this.scrollWindowTo(top);
                return;
            }
        }

        this.scrollToCurrentHour();
    }

    private getStickyOffset(): number {
        const header = document.querySelector('.dashboard-header')?.getBoundingClientRect().height ?? 0;
        if (!this.compactProgressVisible()) return header;
        const compact = document.querySelector('.compact-header-content');
        const progress = document.querySelector('.sticky-daily-progress');
        return (compact?.getBoundingClientRect().height ?? 52)
            + (this.showDailyProgress && !this.isFutureDate && !this.loading() && !this.error() ? (progress?.getBoundingClientRect().height ?? 5) : 0);
    }

    private getAutoScrollViewportOffset(): number {
        if (typeof window === 'undefined') {
            return 240;
        }

        return Math.max(240, Math.floor(window.innerHeight * 0.34));
    }

    private scrollWindowTo(targetTop: number): void {
        const maxScrollable = this.getMaxScrollableY();
        if (maxScrollable <= 140) {
            return;
        }

        const boundedTop = Math.max(0, Math.min(targetTop, maxScrollable));
        const distance = Math.abs(window.scrollY - boundedTop);
        if (distance < 12) {
            return;
        }

        if (distance < 120) {
            window.scrollTo({ top: boundedTop, behavior: 'auto' });
            return;
        }

        window.scrollTo({ top: boundedTop, behavior: 'smooth' });
    }

    private getMaxScrollableY(): number {
        const doc = document.documentElement;
        return Math.max(0, doc.scrollHeight - window.innerHeight);
    }

    private autoScrollToRelevantSlotIfNeeded(): void {
        const context = `${this.formatDashboardRequestDate(this.selectedDate())}|${this.selectedUserId() ?? 'all'}`;

        if (this.lastAutoScrollContext === context) {
            return;
        }

        this.lastAutoScrollContext = context;
        if (this.isHistoricalDate || this.isFutureDate) return;
        this.scrollToRelevantSlot();
    }

    private updateAllCompletedStatusAndCelebrate(dashboard: DashboardResponse, dashboardUserId?: number, celebrate = true): void {
        const sessionUserId = this.currentUser?.id;
        const isSessionUserView = !!sessionUserId && dashboardUserId === sessionUserId;

        if (!isSessionUserView) {
            this.showAllCompletedMessage.set(false);
            return;
        }

        const tasks = dashboard.todayInstances ?? [];
        const allCompleted = tasks.length > 0 && tasks.every((task) => task.completed);
        this.showAllCompletedMessage.set(allCompleted);

        const context = `${this.formatDashboardRequestDate(this.selectedDate())}|${sessionUserId}`;
        if (!allCompleted) {
            if (this.lastCompletionCelebrationContext === context) {
                this.lastCompletionCelebrationContext = undefined;
            }
            return;
        }

        if (this.lastCompletionCelebrationContext === context) {
            return;
        }

        this.lastCompletionCelebrationContext = context;

    }

    private startInactivityTimer(): void {
        this.lastActivityEventAt = Date.now();
        this.resetInactivityTimer();
    }

    private resetInactivityTimer(): void {
        this.clearInactivityTimer();
        this.inactivityTimeout = setTimeout(() => {
            this.logout();
        }, this.inactivityTimeoutMs);
    }

    private clearInactivityTimer(): void {
        if (!this.inactivityTimeout) {
            return;
        }

        clearTimeout(this.inactivityTimeout);
        this.inactivityTimeout = undefined;
    }

    private isSelectedDateToday(): boolean {
        return this.toIsoDate(this.selectedDate()) === this.toIsoDate(new Date());
    }

    boardCalendarStart = signal<Date | null>(null);

    get calendarMonthLabel(): string {
        const days = this.weekDays;
        const first = days[0].date;
        const last = days[days.length - 1].date;
        const format = (date: Date) => {
            const label = new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric' }).format(date).replace(' de ', ' ');
            return label.charAt(0).toUpperCase() + label.slice(1);
        };
        return first.getMonth() === last.getMonth() && first.getFullYear() === last.getFullYear()
            ? format(first) : format(first) + ' — ' + format(last);
    }

    get weekDays(): { date: Date; key: string; label: string; day: number }[] {
        const firstDay = new Date(this.selectedDate());
        firstDay.setDate(firstDay.getDate() - firstDay.getDay());
        const boardStart = this.boardCalendarStart();
        if (boardStart) firstDay.setTime(boardStart.getTime());
        return Array.from({ length: 7 }, (_, i) => {
            const date = new Date(firstDay);
            date.setDate(date.getDate() + i);
            return { date, key: this.toIsoDate(date), label: ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'][date.getDay()], day: date.getDate() };
        });
    }

    selectWeekDay(date: Date): void {
        if (!this.canUseDashboardDateNav || this.toIsoDate(date) === this.selectedDateInputValue) return;
        if (!this.weekDays.some(day => day.key === this.toIsoDate(date))) this.boardCalendarStart.set(null);
        this.selectedDate.set(new Date(date));
        this.loadDashboard();
    }

    get completedCount(): number {
        return this.tasks.filter(task => task.completed).length;
    }

    get isDevHost(): boolean {
        return typeof location !== 'undefined' && location.hostname === 'tareas-dev.ioza.dev';
    }

    private calendarTouchStart: { x: number; y: number; lastX: number; lastAt: number; velocity: number; horizontal: boolean } | null = null;
    private calendarSwipeAt = 0;
    private calendarFrame = 0;
    calendarOffset = signal(0);
    get calendarRenderDays() {
        const first = this.weekDays[0].date;
        return Array.from({length: 9}, (_, i) => {
            const date = new Date(first);
            date.setDate(date.getDate() + i - 1);
            return {date, key: this.toIsoDate(date), label: ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'][date.getDay()], day: date.getDate()};
        });
    }
    private moveCalendarPixels(delta: number, width: number): void {
        let offset = this.calendarOffset() + delta;
        while (offset <= -width) { this.shiftBoardDay(1); offset += width; }
        while (offset >= width) { this.shiftBoardDay(-1); offset -= width; }
        this.calendarOffset.set(offset);
    }
    onCalendarTouchStart(event: TouchEvent): void {
        if (event.touches.length !== 1) return;
        cancelAnimationFrame(this.calendarFrame);
        const t = event.touches[0];
        this.calendarTouchStart = {x:t.clientX,y:t.clientY,lastX:t.clientX,lastAt:performance.now(),velocity:0,horizontal:false};
    }
    onCalendarTouchMove(event: TouchEvent): void {
        const s = this.calendarTouchStart;
        if (!s || !event.touches.length) return;
        const t = event.touches[0], now = performance.now();
        if (!s.horizontal) {
            if (Math.abs(t.clientY-s.y)>10 && Math.abs(t.clientY-s.y)>Math.abs(t.clientX-s.x)) { this.cancelCalendarTouch(); return; }
            if (Math.abs(t.clientX-s.x)<8) return;
            s.horizontal = true;
        }
        const dx = t.clientX-s.lastX;
        s.velocity = .35*s.velocity + .65*dx/Math.max(1,now-s.lastAt);
        s.lastX=t.clientX; s.lastAt=now;
        this.moveCalendarPixels(dx,(event.currentTarget as HTMLElement).clientWidth/7);
    }
    onCalendarTouchEnd(event: TouchEvent): void {
        const s=this.calendarTouchStart;
        this.calendarTouchStart=null;
        if (!s?.horizontal) return;
        this.calendarSwipeAt=Date.now();
        if(event.cancelable) event.preventDefault();
        const width=(event.currentTarget as HTMLElement).clientWidth/7;
        if (!width) return;
        const velocity=performance.now()-s.lastAt>100?0:Math.max(-3,Math.min(3,s.velocity));
        const distance=Math.round((this.calendarOffset()+velocity*220)/width)*width-this.calendarOffset();
        const duration=window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:Math.min(850,250+Math.abs(distance)*.6);
        let previous=0; const start=performance.now();
        const animate=(now:number)=>{
            const p=duration?Math.min(1,(now-start)/duration):1;
            const position=distance*(1-Math.pow(1-p,3));
            this.moveCalendarPixels(position-previous,width); previous=position;
            if(p<1) this.calendarFrame=requestAnimationFrame(animate);
            else { if(Math.abs(this.calendarOffset())>width/2) this.shiftBoardDay(this.calendarOffset()<0?1:-1); this.calendarOffset.set(0); this.calendarSwipeAt=Date.now(); }
        };
        this.calendarFrame=requestAnimationFrame(animate);
    }
    cancelCalendarTouch(): void { this.calendarTouchStart=null; cancelAnimationFrame(this.calendarFrame); this.calendarOffset.set(0); }

    selectCalendarStripDay(date: Date): void {
        if (Date.now() - this.calendarSwipeAt < 350) return;
        this.selectWeekDay(date);
    }

    shiftBoardDay(direction: number): void {
        if (!this.canUseDashboardDateNav) return;
        const firstDay = new Date(this.weekDays[0].date);
        firstDay.setDate(firstDay.getDate() + direction);
        this.boardCalendarStart.set(firstDay);
    }

    private shiftSelectedDate(days: number): void {
        const nextDate = new Date(this.selectedDate());
        nextDate.setDate(nextDate.getDate() + days);
        this.boardCalendarStart.set(null);
        this.selectedDate.set(nextDate);
        this.loadDashboard();
    }

    private formatDashboardRequestDate(date: Date): string {
        const day = String(date.getDate()).padStart(2, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const year = date.getFullYear();
        return `${day}${month}${year}`;
    }

    private toIsoDate(date: Date): string {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }
}
