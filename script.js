// TaskBridge — Grand Académie Script

document.addEventListener('DOMContentLoaded', () => {

    // ── PAGE INIT ─────────────────────────────────────────
    // Handled by CSS View Transitions primarily now.
  
    // ── SMOOTH PAGE TRANSITIONS ───────────────────────────────
    document.querySelectorAll('a[href]').forEach(link => {
      const href = link.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('mailto') || href.startsWith('tel') || link.target === '_blank') return;
      if (link.classList.contains('modal-close')) return;
      if (href === 'login.html') return; // Let auth-sidebar.js handle sign out

      link.addEventListener('click', e => {
        e.preventDefault();
        document.body.style.opacity = '0';
        setTimeout(() => { window.location.href = href; }, 120);
      });
    });
  
    // Form submits → navigate with fade
    document.querySelectorAll('form').forEach(form => {
      const action = form.getAttribute('action');
      if (action && !action.startsWith('http')) {
        form.addEventListener('submit', e => {
          // Let inline handlers run first (modals override this)
          if (form.id === 'newTaskForm') return;
          e.preventDefault();
          document.body.style.opacity = '0';
          setTimeout(() => { window.location.href = action; }, 120);
        });
      }
    });
  
    // ── TASK CHECKBOXES ───────────────────────────────────────
    function attachCheckListeners() {
      document.querySelectorAll('.t-check, .check-circle').forEach(circle => {
        if (circle.dataset.bound) return;
        circle.dataset.bound = 'true';
        circle.addEventListener('click', function(e) {
          e.stopPropagation();
          this.classList.toggle('checked');
          const row = this.closest('.task-row') || this.closest('.task-list-item');
          if (row) {
            const title = row.querySelector('h4');
            const meta  = row.querySelector('.t-meta, p');
            if (this.classList.contains('checked')) {
              if (title) { title.style.textDecoration = 'line-through'; title.style.color = 'var(--t-muted)'; }
              if (meta)  meta.style.opacity = '0.45';
              row.style.opacity = '0.55';
            } else {
              if (title) { title.style.textDecoration = 'none'; title.style.color = 'var(--t-primary)'; }
              if (meta)  meta.style.opacity = '1';
              row.style.opacity = '1';
            }
          }
          updateCompletedCount();
        });
      });
    }
    attachCheckListeners();
  
    // Re-attach after new tasks are added (called from inline scripts)
    window.reattachChecks = attachCheckListeners;
  
    // ── FILTER TABS ───────────────────────────────────────────
    const tabs  = document.querySelectorAll('.t-tab');
    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        tabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        const filter = tab.getAttribute('data-filter');
        const currentTasks = document.querySelectorAll('.task-row');
        let visibleCount = 0;
        currentTasks.forEach(task => {
          const isVisible = filter === 'all' || task.getAttribute('data-status') === filter;
          task.style.display = isVisible ? 'flex' : 'none';
          if (isVisible) visibleCount++;
        });
        
        // Handle Empty State Visibility
        const emptyState = document.querySelector('.empty-state');
        if (emptyState) {
          emptyState.style.display = visibleCount === 0 ? 'flex' : 'none';
          if (visibleCount === 0) {
            emptyState.innerHTML = `<svg width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg><span>No ${filter === 'all' ? '' : filter + ' '}tasks found.</span>`;
          }
        }
      });
    });
  
    // ── COMPLETED COUNT ───────────────────────────────────────
    function updateCompletedCount() {
      const checked = document.querySelectorAll('.task-row .t-check.checked').length;
      const el = document.querySelector('.metric-card h2');
      if (el) el.textContent = 8 + checked;
    }
  
    // ── CALENDAR DAYS ─────────────────────────────────────────
    document.querySelectorAll('.cal-day').forEach(day => {
      day.addEventListener('click', function() {
        document.querySelectorAll('.cal-day').forEach(d => d.classList.remove('active'));
        this.classList.add('active');
      });
    });
  
    // ── ACTIVE SIDEBAR NAV ────────────────────────────────────
    const currentPage = window.location.pathname.split('/').pop() || 'index.html';
    document.querySelectorAll('.app-nav .nav-item').forEach(item => {
      const href = item.getAttribute('href') || '';
      if (href && href !== '#' && href === currentPage) {
        document.querySelectorAll('.app-nav .nav-item').forEach(n => n.classList.remove('active'));
        item.classList.add('active');
      }
    });
  
    // ── SEARCH SHORTCUT ───────────────────────────────────────
    document.querySelectorAll('.search-bar input, .search-box input').forEach(input => {
      input.addEventListener('keydown', e => { if (e.key === 'Escape') input.blur(); });
    });
  
    // ── PROGRESS BARS ANIMATE ─────────────────────────────────
    document.querySelectorAll('.progress-fill').forEach(bar => {
      const w = bar.style.width;
      bar.style.width = '0';
      setTimeout(() => { bar.style.width = w; }, 300);
    });
  
  });
  
  // ── TOAST (global) ────────────────────────────────────────
  function showToast(msg) {
    const toast = document.getElementById('toast');
    const msgEl = document.getElementById('toastMsg');
    if (!toast) return;
    if (msgEl) msgEl.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3500);
  }