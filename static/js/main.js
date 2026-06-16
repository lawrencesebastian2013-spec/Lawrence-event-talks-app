document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const refreshBtn = document.getElementById('refresh-btn');
    const updateTimeEl = document.getElementById('update-time');
    const statusDot = document.getElementById('status-dot');
    const filtersContainer = document.getElementById('filters');
    const feedContainer = document.getElementById('feed-container');
    
    // Floating Bar Elements
    const floatingBar = document.getElementById('floating-bar');
    const barPreview = document.getElementById('bar-preview');
    const tweetBtn = document.getElementById('tweet-btn');
    const cancelSelectionBtn = document.getElementById('cancel-selection-btn');
    
    // Application State
    let releasesData = [];
    let selectedUpdate = null;
    let activeFilter = 'ALL';
    
    // Fetch and Load Releases
    async function loadReleases(forceRefresh = false) {
        setLoadingState(true);
        selectedUpdate = null;
        updateFloatingBar();
        
        try {
            const url = forceRefresh ? '/api/releases?refresh=true' : '/api/releases';
            const response = await fetch(url);
            if (!response.ok) throw new Error('Network response was not ok');
            
            const data = await response.json();
            releasesData = data.releases || [];
            
            // Render UI components
            renderFilters();
            renderFeed();
            
            // Update cache/fetch status time
            const lastUpdated = data.cached_time ? new Date(data.cached_time * 1000) : new Date();
            updateTimeEl.textContent = `Last sync: ${lastUpdated.toLocaleTimeString()}`;
            
            if (data.error) {
                console.error(data.error);
                updateTimeEl.textContent = `Sync Error (fallback loaded)`;
            }
        } catch (error) {
            console.error('Failed to load release notes:', error);
            feedContainer.innerHTML = `
                <div class="empty-state glass">
                    <svg width="48" height="48" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
                    </svg>
                    <h3>Failed to load release notes</h3>
                    <p>${error.message || 'Please check your backend server and connection.'}</p>
                    <button class="btn btn-primary" style="margin-top: 1.5rem;" onclick="window.location.reload()">Retry Connection</button>
                </div>
            `;
        } finally {
            setLoadingState(false);
        }
    }
    
    // Manage Loading Animation States
    function setLoadingState(isLoading) {
        if (isLoading) {
            refreshBtn.classList.add('loading');
            refreshBtn.disabled = true;
            statusDot.classList.add('loading');
        } else {
            refreshBtn.classList.remove('loading');
            refreshBtn.disabled = false;
            statusDot.classList.remove('loading');
        }
    }
    
    // Get unique categories from releases for filter badges
    function getCategories() {
        const categories = new Set();
        releasesData.forEach(entry => {
            entry.updates.forEach(update => {
                if (update.type) {
                    categories.add(update.type.toUpperCase());
                }
            });
        });
        return ['ALL', ...Array.from(categories)];
    }
    
    // Render Category Filter Badges
    function renderFilters() {
        const categories = getCategories();
        filtersContainer.innerHTML = '';
        
        categories.forEach(category => {
            const badge = document.createElement('button');
            badge.className = `filter-badge ${activeFilter === category ? 'active' : ''}`;
            badge.textContent = category;
            badge.addEventListener('click', () => {
                activeFilter = category;
                // Update badge states
                document.querySelectorAll('.filter-badge').forEach(b => b.classList.remove('active'));
                badge.classList.add('active');
                renderFeed();
                
                // Deselect if active filter hides the selected card
                if (selectedUpdate && !isUpdateVisible(selectedUpdate)) {
                    selectedUpdate = null;
                    updateFloatingBar();
                }
            });
            filtersContainer.appendChild(badge);
        });
    }
    
    // Check if a specific update matches the current active filter
    function isUpdateVisible(update) {
        if (activeFilter === 'ALL') return true;
        return update.type.toUpperCase() === activeFilter;
    }
    
    // Render Release Feed Grouped By Date
    function renderFeed() {
        feedContainer.innerHTML = '';
        
        let visibleEntriesCount = 0;
        
        releasesData.forEach(entry => {
            // Filter updates within the entry
            const visibleUpdates = entry.updates.filter(isUpdateVisible);
            
            if (visibleUpdates.length === 0) return;
            visibleEntriesCount++;
            
            const dateGroup = document.createElement('div');
            dateGroup.className = 'date-group';
            
            const dateHeader = document.createElement('div');
            dateHeader.className = 'date-header';
            dateHeader.innerHTML = `
                ${entry.date}
                ${entry.link ? `<span class="date-link"><a href="${entry.link}" target="_blank" rel="noopener noreferrer">Original Notes ↗</a></span>` : ''}
            `;
            dateGroup.appendChild(dateHeader);
            
            const listContainer = document.createElement('div');
            listContainer.className = 'updates-list';
            
            visibleUpdates.forEach(update => {
                const card = document.createElement('div');
                card.className = `update-card glass ${selectedUpdate && selectedUpdate.id === update.id ? 'selected' : ''}`;
                
                // Determine badge color class based on update type
                let badgeClass = 'badge-generic';
                const typeLower = update.type.toLowerCase();
                if (typeLower.includes('feature')) badgeClass = 'badge-feature';
                else if (typeLower.includes('issue')) badgeClass = 'badge-issue';
                else if (typeLower.includes('deprecation')) badgeClass = 'badge-deprecation';
                else if (typeLower.includes('update')) badgeClass = 'badge-update';
                
                card.innerHTML = `
                    <div class="selector-container">
                        <div class="custom-checkbox"></div>
                    </div>
                    <div class="card-content">
                        <div class="card-header">
                            <span class="badge ${badgeClass}">${update.type}</span>
                        </div>
                        <div class="update-desc">${update.description_html}</div>
                    </div>
                `;
                
                // Selection interaction
                card.addEventListener('click', (e) => {
                    // Prevent navigation clicks inside description (links) from toggling selection
                    if (e.target.tagName === 'A' || e.target.closest('a')) return;
                    
                    if (selectedUpdate && selectedUpdate.id === update.id) {
                        // De-select
                        selectedUpdate = null;
                        card.classList.remove('selected');
                    } else {
                        // Remove previous selection visual classes
                        document.querySelectorAll('.update-card').forEach(c => c.classList.remove('selected'));
                        // Select current
                        selectedUpdate = {
                            ...update,
                            date: entry.date,
                            link: entry.link
                        };
                        card.classList.add('selected');
                    }
                    updateFloatingBar();
                });
                
                listContainer.appendChild(card);
            });
            
            dateGroup.appendChild(listContainer);
            feedContainer.appendChild(dateGroup);
        });
        
        // Show empty state if no release notes match the filter criteria
        if (visibleEntriesCount === 0) {
            feedContainer.innerHTML = `
                <div class="empty-state glass">
                    <svg width="48" height="48" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
                    </svg>
                    <h3>No matching updates found</h3>
                    <p>There are no release items matching the category "${activeFilter}" at this time.</p>
                </div>
            `;
        }
    }
    
    // Update Floating Action Bar display state & content preview
    function updateFloatingBar() {
        if (selectedUpdate) {
            barPreview.textContent = `[${selectedUpdate.date}] [${selectedUpdate.type}]: ${selectedUpdate.description_text.trim()}`;
            floatingBar.classList.add('active');
        } else {
            floatingBar.classList.remove('active');
            // Remove checkmarks from cards
            document.querySelectorAll('.update-card').forEach(c => c.classList.remove('selected'));
        }
    }
    
    // Compose Tweet and open Web Intent
    function composeTweet() {
        if (!selectedUpdate) return;
        
        const dateTag = `[${selectedUpdate.date}]`;
        const typeTag = `[${selectedUpdate.type}]`;
        
        // Format description and truncate if necessary
        let description = selectedUpdate.description_text.replace(/\s+/g, ' ').trim();
        
        // Base structure of tweet
        const prefix = `BigQuery ${typeTag} ${dateTag}: `;
        const suffix = `\n\n#GoogleCloud #BigQuery`;
        const link = selectedUpdate.link ? ` ${selectedUpdate.link}` : '';
        
        // Twitter allows 280 characters. Let's calculate bounds:
        // Max desc length = 280 - prefix length - suffix length - link length (Twitter URL wrapping wraps all URLs to 23 chars)
        const linkCost = selectedUpdate.link ? 24 : 0; // 23 chars for https URL + 1 char space
        const maxDescLength = 280 - prefix.length - suffix.length - linkCost;
        
        if (description.length > maxDescLength) {
            description = description.substring(0, maxDescLength - 3) + '...';
        }
        
        const tweetText = `${prefix}${description}${suffix}${link}`;
        
        // Generate Twitter Web Intent URL
        const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
        
        // Open Twitter Composer in a new tab
        window.open(twitterIntentUrl, '_blank', 'noopener,noreferrer');
    }
    
    // Event Listeners
    refreshBtn.addEventListener('click', () => loadReleases(true));
    tweetBtn.addEventListener('click', composeTweet);
    cancelSelectionBtn.addEventListener('click', () => {
        selectedUpdate = null;
        updateFloatingBar();
    });
    
    // Initial Load
    loadReleases();
});
