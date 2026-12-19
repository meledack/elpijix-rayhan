{{-- Animasi UI global: GSAP + ScrollTrigger (teks), Motion (masuk & hover), Lenis (smooth scroll). --}}
<div class="ui-progress" aria-hidden="true"></div>

<style>
    /* ---------- Lenis smooth scroll ---------- */
    html.lenis, html.lenis body { height: auto; }
    html.lenis { scroll-behavior: auto !important; }
    .lenis.lenis-smooth [data-lenis-prevent] { overscroll-behavior: contain; }
    .lenis.lenis-stopped { overflow: hidden; }
    .lenis.lenis-smooth iframe { pointer-events: none; }

    /* ---------- Scroll progress & topbar ---------- */
    .ui-progress {
        position: fixed;
        inset: 0 0 auto 0;
        height: 2px;
        z-index: 70;
        pointer-events: none;
        background: linear-gradient(90deg, #059669, #2dd4bf 55%, #a7f3d0);
        transform: scaleX(0);
        transform-origin: 0 50%;
        opacity: .9;
    }

    .topbar { transition: box-shadow .3s ease, background-color .3s ease; }
    .topbar.is-scrolled {
        background: rgba(255, 255, 255, .93);
        box-shadow: 0 18px 38px -34px rgba(15, 23, 42, .55);
    }

    /* ---------- Kartu: transisi hover & entrance ---------- */
    main .ui-motion-card {
        transition: box-shadow .3s cubic-bezier(.22, 1, .36, 1),
                    border-color .3s ease,
                    background-color .3s ease,
                    color .2s ease;
    }

    main .ui-lift:hover {
        box-shadow: 0 26px 50px -36px rgba(15, 23, 42, .38),
                    0 4px 10px -6px rgba(15, 23, 42, .08);
        border-color: rgba(16, 185, 129, .22);
    }

    /* ---------- Tipografi ---------- */
    main h1, main h2, .page-title, .section-title { text-wrap: balance; }
    main p { text-wrap: pretty; }
    main h1[id], main h2[id], main h3[id], main section[id] { scroll-margin-top: 6rem; }

    /* ---------- Kartu & tabel daftar ---------- */
    main .bg-white.rounded-xl.shadow-sm,
    main .bg-white.rounded-2xl.shadow-sm {
        border-radius: 1rem;
        border-color: #e7edf2;
    }

    main nav[role="navigation"][aria-label="Pagination Navigation"] {
        padding: .85rem 1rem;
        border-top: 1px solid #eef2f7;
    }

    /* ---------- Panel yang muncul (chat mengambang & ingatan AI) ---------- */
    #gasai-panel:not(.hidden),
    #memory-panel:not(.hidden) {
        animation: uiPanelIn .26s cubic-bezier(.16, 1, .3, 1);
    }

    @keyframes uiPanelIn {
        from { opacity: 0; transform: translateY(9px) scale(.985); }
        to { opacity: 1; transform: translateY(0) scale(1); }
    }

    /* Kartu disembunyikan hanya saat animasi siap. Kelas ui-anim dilepas
       otomatis bila pustaka gagal dimuat, sehingga konten tetap terlihat. */
    html.ui-anim main .card-soft,
    html.ui-anim main .stat-card,
    html.ui-anim main .section-card,
    html.ui-anim main .table-card,
    html.ui-anim main .quick-action,
    html.ui-anim main .ai-banner,
    html.ui-anim main .bg-white.rounded-xl.shadow-sm,
    html.ui-anim main .bg-white.rounded-2xl.shadow-sm,
    html.ui-anim main [data-motion-card] { opacity: 0; }

    .ui-word {
        display: inline-block;
    }

    @media (prefers-reduced-motion: reduce) {
        html { scroll-behavior: auto !important; }

        html.ui-anim main .card-soft,
        html.ui-anim main .stat-card,
        html.ui-anim main .section-card,
        html.ui-anim main .table-card,
        html.ui-anim main .quick-action,
        html.ui-anim main .ai-banner,
        html.ui-anim main .bg-white.rounded-xl.shadow-sm,
        html.ui-anim main .bg-white.rounded-2xl.shadow-sm,
        html.ui-anim main [data-motion-card] { opacity: 1 !important; }
    }

    /* Jangan pernah mencetak kartu atau judul dalam keadaan belum dianimasikan. */
    @media print {
        .ui-progress { display: none !important; }

        main .card-soft,
        main .stat-card,
        main .section-card,
        main .table-card,
        main .quick-action,
        main .ai-banner,
        main .bg-white.rounded-xl.shadow-sm,
        main .bg-white.rounded-2xl.shadow-sm,
        main [data-motion-card],
        .ui-word {
            opacity: 1 !important;
            transform: none !important;
        }
    }
</style>

<script src="{{ asset('vendor/anim/gsap.min.js') }}" defer></script>
<script src="{{ asset('vendor/anim/ScrollTrigger.min.js') }}" defer></script>
<script src="{{ asset('vendor/anim/motion.js') }}" defer></script>
<script src="{{ asset('vendor/anim/lenis.min.js') }}" defer></script>

<script>
(function () {
    'use strict';

    function boot() {
        var root = document.documentElement;
        var reduce = false;

        try {
            reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        } catch (error) {
            reduce = false;
        }

        function revealEverything() {
            var selector = 'main .card-soft, main .stat-card, main .section-card, main .table-card, ' +
                'main .quick-action, main .ai-banner, main .bg-white.rounded-xl.shadow-sm, ' +
                'main .bg-white.rounded-2xl.shadow-sm, main [data-motion-card]';

            document.querySelectorAll(selector).forEach(function (element) {
                element.style.opacity = '';
                element.style.transform = '';
                element.style.willChange = '';
            });

            document.querySelectorAll('.ui-word').forEach(function (word) {
                word.style.opacity = '';
                word.style.transform = '';
            });
        }

        initChrome();

        if (reduce) {
            root.classList.remove('ui-anim');
            return;
        }

        var gsap = window.gsap;
        var ScrollTrigger = window.ScrollTrigger;
        var Motion = window.Motion;
        var hasGsap = !!(gsap && ScrollTrigger);
        var hasMotion = !!(Motion && typeof Motion.animate === 'function' && typeof Motion.inView === 'function');
        var hasLenis = typeof window.Lenis === 'function';

        try {
            if (hasGsap) {
                gsap.registerPlugin(ScrollTrigger);
                ScrollTrigger.config({ ignoreMobileResize: true });
            }

            if (hasLenis) {
                initLenis(hasGsap);
            }

            if (hasGsap) {
                initWords();
                initParallax();
            }

            if (hasMotion) {
                initCards();
            }

            window.__uiMotionReady = true;
            root.classList.remove('ui-anim');

            if (hasGsap) {
                ScrollTrigger.refresh();
                window.addEventListener('load', function () {
                    ScrollTrigger.refresh();
                });
            }
        } catch (error) {
            root.classList.remove('ui-anim');
            revealEverything();

            if (window.console && console.warn) {
                console.warn('Animasi UI dinonaktifkan:', error);
            }
        }

        function initChrome() {
            var bar = document.querySelector('.ui-progress');
            var topbar = document.querySelector('.topbar');
            var ticking = false;

            var update = function () {
                ticking = false;

                var max = document.documentElement.scrollHeight - window.innerHeight;
                var y = Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);

                if (bar) {
                    bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(y / max, 1) : 0) + ')';
                }

                if (topbar) {
                    topbar.classList.toggle('is-scrolled', y > 6);
                }
            };

            var schedule = function () {
                if (ticking) {
                    return;
                }

                ticking = true;
                window.requestAnimationFrame(update);
            };

            window.addEventListener('scroll', schedule, { passive: true });
            window.addEventListener('resize', schedule, { passive: true });
            update();
        }

        function initLenis(withGsap) {
            var lenis = new window.Lenis({
                lerp: 0.08,
                smoothWheel: true,
                wheelMultiplier: 1,
                touchMultiplier: 1.2,
                anchors: { offset: -88 }
            });

            window.__lenis = lenis;

            if (withGsap) {
                lenis.on('scroll', ScrollTrigger.update);
                gsap.ticker.add(function (time) {
                    lenis.raf(time * 1000);
                });
                gsap.ticker.lagSmoothing(0);
            } else {
                var frame = function (time) {
                    lenis.raf(time);
                    window.requestAnimationFrame(frame);
                };
                window.requestAnimationFrame(frame);
            }

            // Area gulir di dalam aplikasi tetap memakai scroll native agar
            // sidebar, daftar chat, dan tabel tidak "melawan" Lenis.
            document.querySelectorAll(
                '.sidebar-scroll, #chat-messages, #gasai-messages, #memory-list, ' +
                '.table-scroll, .overflow-y-auto, .overflow-auto'
            ).forEach(function (element) {
                element.setAttribute('data-lenis-prevent', '');
            });
        }

        function initWords() {
            document.querySelectorAll('main h1, main h2').forEach(function (heading) {
                if (heading.closest('[data-no-split], table, nav, form, .dropdown-panel')) {
                    return;
                }

                if (!heading.offsetParent || heading.closest('[hidden], .hidden')) {
                    return;
                }

                if (heading.classList.contains('truncate') || heading.classList.contains('line-clamp-1')) {
                    return;
                }

                var text = (heading.textContent || '').replace(/\s+/g, ' ').trim();

                if (text.length < 4 || text.length > 170) {
                    return;
                }

                if (heading.querySelector('input, select, textarea, button')) {
                    return;
                }

                var words = splitWords(heading);

                if (words.length < 2) {
                    return;
                }

                var fontSize = parseFloat(window.getComputedStyle(heading).fontSize) || 18;
                var offset = Math.min(Math.max(Math.round(fontSize * 0.45), 8), 18);

                gsap.set(words, { y: offset, opacity: 0, willChange: 'transform, opacity' });
                gsap.to(words, {
                    y: 0,
                    opacity: 1,
                    duration: 0.62,
                    ease: 'power3.out',
                    stagger: 0.03,
                    scrollTrigger: {
                        trigger: heading,
                        start: 'top 88%',
                        once: true
                    },
                    onComplete: function () {
                        gsap.set(words, { clearProps: 'willChange' });
                    }
                });
            });
        }

        function splitWords(element) {
            var walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, {
                acceptNode: function (node) {
                    if (!node.nodeValue || !node.nodeValue.trim()) {
                        return NodeFilter.FILTER_REJECT;
                    }

                    var parent = node.parentElement;

                    if (!parent || parent.closest('svg, script, style, input, select, textarea')) {
                        return NodeFilter.FILTER_REJECT;
                    }

                    return NodeFilter.FILTER_ACCEPT;
                }
            });

            var nodes = [];
            while (walker.nextNode()) {
                nodes.push(walker.currentNode);
            }

            var words = [];

            nodes.forEach(function (node) {
                var fragment = document.createDocumentFragment();

                node.nodeValue.split(/(\s+)/).forEach(function (part) {
                    if (part === '') {
                        return;
                    }

                    if (/^\s+$/.test(part)) {
                        fragment.appendChild(document.createTextNode(part));
                        return;
                    }

                    var span = document.createElement('span');
                    span.className = 'ui-word';
                    span.textContent = part;
                    fragment.appendChild(span);
                    words.push(span);
                });

                node.parentNode.replaceChild(fragment, node);
            });

            return words;
        }

        function initParallax() {
            if (window.matchMedia && window.matchMedia('(max-width: 767px)').matches) {
                return;
            }

            document.querySelectorAll('main .blur-2xl').forEach(function (ornament) {
                var trigger = ornament.closest('section, main > div, .card-soft') || ornament.parentElement;

                if (!trigger) {
                    return;
                }

                gsap.to(ornament, {
                    yPercent: 10,
                    ease: 'none',
                    force3D: true,
                    scrollTrigger: {
                        trigger: trigger,
                        start: 'top bottom',
                        end: 'bottom top',
                        scrub: 0.8
                    }
                });
            });
        }

        function initCards() {
            var selector = '.card-soft, .stat-card, .section-card, .table-card, ' +
                '.quick-action, .ai-banner, .bg-white.rounded-xl.shadow-sm, ' +
                '.bg-white.rounded-2xl.shadow-sm, [data-motion-card]';

            var cards = Array.prototype.slice.call(document.querySelectorAll('main ' + selector))
                .filter(function (element) {
                    if (element.closest('[data-no-motion]')) {
                        return false;
                    }

                    // Jangan sembunyikan elemen yang memang sedang tidak tampil
                    // (tab, modal, panel ingatan). Saat dibuka nanti elemen tetap
                    // terlihat normal meski tidak ikut animasi masuk.
                    if (element.closest('.hidden, [hidden]')) {
                        return false;
                    }

                    var style = window.getComputedStyle(element);

                    if (style.display === 'none' || style.visibility === 'hidden') {
                        return false;
                    }

                    var rect = element.getBoundingClientRect();

                    return rect.width > 0 && rect.height > 0;
                });

            if (!cards.length) {
                return;
            }

            // Hanya kontainer terluar yang dianimasikan. Elemen kartu di dalam
            // kartu lain ikut muncul bersama induknya, sehingga tidak ada anak
            // yang tertinggal transparan saat induknya sudah terlihat.
            cards = cards.filter(function (element) {
                var parent = element.parentElement;

                while (parent) {
                    if (cards.indexOf(parent) !== -1) {
                        return false;
                    }

                    parent = parent.parentElement;
                }

                return true;
            });

            var pending = [];

            cards.forEach(function (element) {
                element.classList.add('ui-motion-card');
                element.style.opacity = '0';

                var index = 0;

                if (element.parentElement) {
                    index = Array.prototype.slice.call(element.parentElement.children)
                        .filter(function (sibling) {
                            return sibling.matches && sibling.matches(selector);
                        })
                        .indexOf(element);
                }

                var delay = Math.min(Math.max(index, 0), 4) * 0.04;
                var finished = false;

                var finish = function () {
                    if (finished) {
                        return;
                    }

                    finished = true;
                    element.style.willChange = 'auto';
                    element.dataset.motionDone = '1';
                };

                var reveal = function () {
                    if (element.dataset.motionIn === '1') {
                        return;
                    }

                    // Ditandai sejak awal agar inView dan jaring pengaman
                    // gulir tidak menjalankan animasi yang sama dua kali.
                    element.dataset.motionIn = '1';
                    element.style.willChange = 'transform, opacity';

                    var animation = Motion.animate(element, {
                        opacity: [0, 1],
                        y: [22, 0]
                    }, {
                        duration: 0.7,
                        delay: delay,
                        easing: [0.16, 1, 0.3, 1]
                    });

                    if (animation && typeof animation.then === 'function') {
                        animation.then(finish, finish);
                    } else {
                        window.setTimeout(finish, 900);
                    }
                };

                Motion.inView(element, reveal, {
                    amount: 0.1,
                    margin: '0px 0px -4% 0px'
                });

                pending.push({ element: element, reveal: reveal });
            });

            // Jaring pengaman: lompatan gulir (anchor, restore posisi, atau
            // gulir sangat cepat) bisa melewati kartu tanpa memicu inView.
            // Kartu yang sudah terlewati langsung dimunculkan agar tidak
            // tertinggal transparan.
            var sweeping = false;

            var sweep = function () {
                if (!pending.length) {
                    return;
                }

                var limit = window.innerHeight;

                pending = pending.filter(function (item) {
                    if (!item.element.isConnected) {
                        return false;
                    }

                    var rect = item.element.getBoundingClientRect();

                    if (rect.width === 0 && rect.height === 0) {
                        return false;
                    }

                    if (rect.top < limit) {
                        item.reveal();
                        return false;
                    }

                    return true;
                });
            };

            var scheduleSweep = function () {
                if (sweeping) {
                    return;
                }

                sweeping = true;
                window.requestAnimationFrame(function () {
                    sweeping = false;
                    sweep();
                });
            };

            window.addEventListener('scroll', scheduleSweep, { passive: true });
            window.addEventListener('resize', scheduleSweep, { passive: true });
            window.setTimeout(scheduleSweep, 250);
            window.setTimeout(scheduleSweep, 1200);

            if (!window.matchMedia || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
                return;
            }

            cards.forEach(function (element) {
                if (!element.matches('.card-soft, .stat-card, .section-card, .table-card, .quick-action, ' +
                    '.bg-white.rounded-xl.shadow-sm, .bg-white.rounded-2xl.shadow-sm, [data-motion-hover]')) {
                    return;
                }

                // Jangan angkat kartu yang berisi peta/iframe atau formulir:
                // gerakan kecil saat menggeser peta/mengetik terasa mengganggu.
                if (element.querySelector('.leaflet-container, iframe, #map, input, textarea, select, #chat-messages')) {
                    return;
                }

                element.classList.add('ui-lift');
                var hoverAnimation = null;

                Motion.hover(element, function () {
                    if (element.dataset.motionDone !== '1') {
                        return;
                    }

                    // Periksa ulang saat hover: peta Leaflet atau form bisa
                    // saja baru dirender setelah animasi disiapkan.
                    if (element.querySelector('.leaflet-container, iframe, #map, input, textarea, select, #chat-messages')) {
                        return;
                    }

                    hoverAnimation = Motion.animate(element, { y: -3 }, {
                        duration: 0.28,
                        easing: [0.22, 1, 0.36, 1]
                    });

                    return function () {
                        if (hoverAnimation) {
                            hoverAnimation.stop();
                        }

                        Motion.animate(element, { y: 0 }, {
                            duration: 0.36,
                            easing: [0.22, 1, 0.36, 1]
                        });
                    };
                });
            });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
</script>
