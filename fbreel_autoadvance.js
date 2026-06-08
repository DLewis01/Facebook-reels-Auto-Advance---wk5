// ==UserScript==
// @name         Facebook Reels Auto-Advance
// @namespace    http://tampermonkey.net/
// @version      4.0
// @description  Auto-advance with test button and improved video detection
// @author       Darryl Lewis
// @match        https://www.facebook.com/reel/*
// @match        https://facebook.com/reel/*
// @grant        GM_addStyle
// ==/UserScript==

(function() {
    'use strict';

    // Track active listeners for cleanup
    const activeListeners = new Map();
    let isAdvancing = false;
    let lastAdvanceTime = 0;

    function addStyles(css) {
        const style = document.createElement('style');
        style.textContent = css;
        document.head.appendChild(style);
    }

    addStyles(`
        #reelTestBtn {
            position: fixed;
            top: 350px;
            right: 100px;
            z-index: 99999;
            background: #1877f2;
            color: white;
            border: none;
            padding: 8px 12px;
            border-radius: 4px;
            font-weight: bold;
            cursor: pointer;
            box-shadow: 0 2px 4px rgba(0,0,0,0.2);
        }
        #reelTestBtn:hover {
            background: #166fe5;
        }
    `);

    // Create test button
    function createTestButton() {
        const btn = document.createElement('button');
        btn.id = 'reelTestBtn';
        btn.textContent = 'Next Reel';
        btn.onclick = () => {
            advanceToNextReel();
        };
        document.body.appendChild(btn);
    }

    // Main advance function with cooldown
    function advanceToNextReel() {
        // Cooldown check - prevent multiple advances within 1 second
        const now = Date.now();
        if (now - lastAdvanceTime < 1000) {
            console.log('Advance on cooldown, skipping');
            return false;
        }
        
        if (isAdvancing) {
            console.log('Already advancing');
            return false;
        }
        
        isAdvancing = true;
        const nextCard = document.querySelector('div[aria-label="Next card"][role="button"]');
        if (nextCard) {
            console.log('Found next card, clicking...');
            nextCard.click();
            lastAdvanceTime = Date.now();
            
            // Reset after navigation
            setTimeout(() => {
                isAdvancing = false;
                console.log('Advance complete');
            }, 1000);
            
            return true;
        }
        
        console.log('Next card not found');
        isAdvancing = false;
        return false;
    }

    // Create a deduplicated event handler
    function createVideoEndHandler() {
        let called = false;
        
        return function() {
            if (called) return;
            called = true;
            
            console.log('Video end handler triggered');
            
            // Reset called flag after a delay
            setTimeout(() => {
                called = false;
            }, 2000);
            
            // Advance with a small delay
            setTimeout(() => {
                advanceToNextReel();
            }, 300);
        };
    }

    // Setup video detection with proper cleanup
    function setupVideoDetection() {
        // Clean up old listeners first
        cleanupOldListeners();
        
        // Find all videos (including those in shadow DOM)
        const videos = Array.from(document.querySelectorAll('video')).concat(
            ...Array.from(document.querySelectorAll('*')).flatMap(el =>
                el.shadowRoot ? Array.from(el.shadowRoot.querySelectorAll('video')) : []
            )
        );

        videos.forEach(video => {
            // Skip if we already have listeners for this video
            if (activeListeners.has(video)) return;
            
            console.log('Setting up listener for video');
            
            // Create unique handlers for this video
            const endHandler = createVideoEndHandler();
            let timeUpdateHandler = null;
            
            // Add ended listener
            video.addEventListener('ended', endHandler);
            
            // Add timeupdate listener (with debouncing)
            timeUpdateHandler = debounce(function(e) {
                const vid = e.target;
                if (vid.duration > 0 && vid.currentTime >= vid.duration - 0.5) {
                    console.log('Video near end');
                    endHandler();
                }
            }, 200);
            
            video.addEventListener('timeupdate', timeUpdateHandler);
            
            // Store references for cleanup
            activeListeners.set(video, {
                ended: endHandler,
                timeupdate: timeUpdateHandler
            });
        });
    }

    // Clean up listeners for videos that no longer exist
    function cleanupOldListeners() {
        for (const [video, listeners] of activeListeners.entries()) {
            // Check if video is still in the document
            if (!document.contains(video) && !isInShadowDOM(video)) {
                video.removeEventListener('ended', listeners.ended);
                video.removeEventListener('timeupdate', listeners.timeupdate);
                activeListeners.delete(video);
                console.log('Cleaned up old video listeners');
            }
        }
    }

    // Helper to check if element is in shadow DOM
    function isInShadowDOM(element) {
        let parent = element.parentNode;
        while (parent) {
            if (parent.toString() === '[object ShadowRoot]') {
                return true;
            }
            parent = parent.parentNode;
        }
        return false;
    }

    // Simple debounce function
    function debounce(func, wait) {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    }

    // Initialize
    createTestButton();
    setupVideoDetection();
    
    // Set up mutation observer
    const observer = new MutationObserver(() => {
        setupVideoDetection();
    });
    
    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

    // Less aggressive interval check
    setInterval(setupVideoDetection, 3000);

    console.log('Facebook Reels Auto-Advance script loaded');
})();
