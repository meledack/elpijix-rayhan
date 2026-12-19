@props([
    'lat' => -6.2,
    'lng' => 106.816666,
    'nama' => 'Pangkalan Gas E-LPG Rayhan',
    'alamat' => '',
    'height' => '360px',
    'zoom' => 16,
    'picker' => false,
    'latInput' => null,
    'lngInput' => null,
])

<div {{ $attributes->merge(['class' => 'peta-lokasi']) }}
     style="height: {{ $height }};"
     data-lat="{{ $lat }}"
     data-lng="{{ $lng }}"
     data-nama="{{ $nama }}"
     data-alamat="{{ $alamat }}"
     data-zoom="{{ $zoom }}"
     data-picker="{{ $picker ? '1' : '0' }}"
     data-lat-input="{{ $latInput }}"
     data-lng-input="{{ $lngInput }}"
     role="application"
     aria-label="Peta lokasi {{ $nama }}"></div>

@once
    @push('styles')
        <link rel="stylesheet" href="{{ asset('vendor/leaflet/leaflet.css') }}">
        <style>
            .peta-lokasi {
                position: relative;
                z-index: 0;
                width: 100%;
                border-radius: 1rem;
                overflow: hidden;
                background: #e8f1ed;
            }
            .peta-lokasi .leaflet-container { font-family: inherit; }
            .peta-lokasi[data-picker="1"] { cursor: crosshair; }
            .peta-pin {
                width: 38px;
                height: 38px;
                border-radius: 50% 50% 50% 0;
                transform: rotate(-45deg);
                background: #059669;
                border: 3px solid #fff;
                box-shadow: 0 8px 20px rgba(4, 120, 87, .35);
                display: flex;
                align-items: center;
                justify-content: center;
            }
            .peta-pin svg { width: 17px; height: 17px; color: #fff; transform: rotate(45deg); }
            .peta-fallback {
                position: absolute;
                inset: 0;
                z-index: 1000;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 1.5rem;
                text-align: center;
                background: linear-gradient(135deg, #ecfdf5, #f0fdfa);
                color: #065f46;
            }
            .peta-fallback a { color: #047857; font-weight: 700; text-decoration: underline; }
            .leaflet-popup-content-wrapper { border-radius: 12px; }
            .leaflet-popup-content { margin: 12px 14px; line-height: 1.45; }
        </style>
    @endpush

    @push('scripts')
        <script src="{{ asset('vendor/leaflet/leaflet.js') }}"></script>
        <script>
            (function () {
                function esc(nilai) {
                    return String(nilai || '').replace(/[&<>"']/g, function (huruf) {
                        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[huruf];
                    });
                }

                function pasangPeta(el) {
                    if (el.dataset.petaSiap === '1' || typeof window.L === 'undefined') return;

                    var lat = parseFloat(el.dataset.lat) || -6.2;
                    var lng = parseFloat(el.dataset.lng) || 106.816666;
                    var zoom = parseInt(el.dataset.zoom, 10) || 16;
                    var nama = el.dataset.nama || 'Lokasi pangkalan';
                    var alamat = el.dataset.alamat || '';
                    var picker = el.dataset.picker === '1';

                    el.dataset.petaSiap = '1';

                    var map = L.map(el, {
                        scrollWheelZoom: false,
                        zoomControl: true,
                        attributionControl: true,
                    }).setView([lat, lng], zoom);

                    var tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                        maxZoom: 19,
                        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
                    }).addTo(map);

                    var pin = L.divIcon({
                        className: '',
                        html: '<div class="peta-pin"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6"/></svg></div>',
                        iconSize: [38, 38],
                        iconAnchor: [19, 38],
                        popupAnchor: [0, -40],
                    });

                    var marker = L.marker([lat, lng], {
                        icon: pin,
                        draggable: picker,
                        autoPan: true,
                        keyboard: true,
                        title: nama,
                    }).addTo(map);

                    var rute = 'https://www.google.com/maps/dir/?api=1&destination=' + lat + ',' + lng;
                    marker.bindPopup(
                        '<strong>' + esc(nama) + '</strong>' +
                        (alamat ? '<br><span style="color:#64748b">' + esc(alamat) + '</span>' : '') +
                        '<br><a href="' + rute + '" target="_blank" rel="noopener" style="color:#047857;font-weight:700">Buka rute →</a>'
                    );
                    marker.bindTooltip(nama, { direction: 'top', offset: [0, -38] });

                    function input(id) {
                        return id ? document.getElementById(id) : null;
                    }

                    var latInput = input(el.dataset.latInput);
                    var lngInput = input(el.dataset.lngInput);

                    function syncInput(nilaiLat, nilaiLng) {
                        if (latInput) latInput.value = Number(nilaiLat).toFixed(7);
                        if (lngInput) lngInput.value = Number(nilaiLng).toFixed(7);

                        el.dispatchEvent(new CustomEvent('peta:change', {
                            detail: { lat: Number(nilaiLat), lng: Number(nilaiLng) },
                            bubbles: true,
                        }));
                    }

                    function pindah(nilaiLat, nilaiLng, ikutGeser) {
                        marker.setLatLng([nilaiLat, nilaiLng]);
                        if (ikutGeser !== false) map.panTo([nilaiLat, nilaiLng]);
                        syncInput(nilaiLat, nilaiLng);
                    }

                    if (picker) {
                        map.on('click', function (e) {
                            pindah(e.latlng.lat, e.latlng.lng);
                            marker.openPopup();
                        });
                        marker.on('dragend', function () {
                            var posisi = marker.getLatLng();
                            pindah(posisi.lat, posisi.lng, false);
                            marker.openPopup();
                        });
                    }

                    el._peta = {
                        map: map,
                        marker: marker,
                        pindah: pindah,
                        setView: function (nilaiLat, nilaiLng) {
                            map.setView([nilaiLat, nilaiLng], Math.max(map.getZoom(), 16));
                            marker.setLatLng([nilaiLat, nilaiLng]);
                            syncInput(nilaiLat, nilaiLng);
                        },
                    };

                    // Leaflet perlu tahu ukuran container setelah layout selesai.
                    window.setTimeout(function () { map.invalidateSize(); }, 180);

                    // Fallback bila tile peta tidak bisa dimuat (offline / jaringan lambat).
                    var gagalTile = 0;
                    var overlay = null;

                    function tampilkanFallback() {
                        if (overlay) return;
                        overlay = document.createElement('div');
                        overlay.className = 'peta-fallback';
                        overlay.innerHTML = '<div><strong>Peta membutuhkan koneksi internet.</strong><br>' +
                            'Titik lokasi tetap tersimpan.<br>' +
                            '<a href="https://www.google.com/maps?q=' + lat + ',' + lng + '" target="_blank" rel="noopener">Buka di Google Maps</a></div>';
                        el.appendChild(overlay);
                    }

                    tiles.on('tileerror', function () {
                        gagalTile++;
                        if (gagalTile >= 4) tampilkanFallback();
                    });
                    tiles.on('tileload', function () {
                        gagalTile = 0;
                        if (overlay) {
                            overlay.remove();
                            overlay = null;
                        }
                    });
                }

                function mulai() {
                    document.querySelectorAll('.peta-lokasi').forEach(pasangPeta);
                }

                if (document.readyState === 'loading') {
                    document.addEventListener('DOMContentLoaded', mulai);
                } else {
                    mulai();
                }
            })();
        </script>
    @endpush
@endonce
