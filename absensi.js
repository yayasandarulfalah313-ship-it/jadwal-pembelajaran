// ============================================================
// SIJAB ABSENSI - Versi Sync (Data lewat Google Sheets)
// FINAL VERSION - dengan perbaikan tombol Kirim
// ============================================================
const ADMIN_USER = 'admin';
const ADMIN_PASS = 'admin123';
const SHEET_URL  = 'https://script.google.com/macros/s/AKfycby7a3bXA2LhVoJzecRgQc3_qfWVk-EWRLl5hrfvMjtnM8tF1Br5KDEg3LxqD-ozo7VaNA/exec';

const WAKTU_MAP = {
    '1': { mulai: '7:30', selesai: '8:10' },
    '2': { mulai: '8:10', selesai: '8:50' },
    '3': { mulai: '8:50', selesai: '9:30' },
    '4': { mulai: '9:30', selesai: '10:10' },
    '5': { mulai: '10:20', selesai: '11:00' },
    '6': { mulai: '11:00', selesai: '11:40' },
    '7': { mulai: '11:40', selesai: '12:20' },
    '8': { mulai: '12:40', selesai: '13:20' }
};

let currentFoto = '';
let currentLokasi = '';
let selectedJadwal = null;
let SYNC_CACHE = { absensi: [], akun: [], sijab: null, lastSync: 0 };

// ============================================================
// NETWORK - POST (avoid CORS preflight)
// ============================================================
async function apiPost(action, data) {
    const payload = Object.assign({ action: action }, data);
    try {
        const res = await fetch(SHEET_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(payload),
            redirect: 'follow'
        });
        return await res.json();
    } catch (e) {
        console.error('API POST error:', e);
        return { ok: false, error: e.message };
    }
}

async function apiGet(action) {
    try {
        const res = await fetch(SHEET_URL + '?action=' + action, { redirect: 'follow' });
        return await res.json();
    } catch (e) {
        console.error('API GET error:', e);
        return { ok: false, error: e.message };
    }
}

// ============================================================
// SYNC - Ambil data dari Sheets
// ============================================================
async function syncFromSheets() {
    const status = document.getElementById('syncStatus');
    if (status) { status.textContent = '⏳ Sync dari server...'; status.style.color = '#555'; }
    
    const [absRes, akunRes, sijabRes] = await Promise.all([
        apiGet('getAbsensi'), apiGet('getAkun'), apiGet('getSijab')
    ]);
    
    if (absRes.ok)  SYNC_CACHE.absensi = absRes.data || [];
    if (akunRes.ok) SYNC_CACHE.akun    = akunRes.data || [];
    if (sijabRes.ok && sijabRes.data) {
        SYNC_CACHE.sijab = sijabRes.data;
        Object.keys(sijabRes.data).forEach(k => {
            localStorage.setItem(k, JSON.stringify(sijabRes.data[k]));
        });
    }
    SYNC_CACHE.lastSync = Date.now();
    
    if (status) {
        status.textContent = `✅ Sync berhasil! (${SYNC_CACHE.absensi.length} absensi, ${SYNC_CACHE.akun.length} akun)`;
        status.style.color = '#28a745';
    }
    return true;
}

// ============================================================
// DATA ACCESS
// ============================================================
function getSijabData() {
    if (SYNC_CACHE.sijab) return SYNC_CACHE.sijab;
    try {
        return {
            guru:   JSON.parse(localStorage.getItem('guru')   || '[]'),
            kelas:  JSON.parse(localStorage.getItem('kelas')  || '[]'),
            mapel:  JSON.parse(localStorage.getItem('mapel')  || '[]'),
            ruang:  JSON.parse(localStorage.getItem('ruang')  || '[]'),
            jadwal: JSON.parse(localStorage.getItem('jadwal') || '[]')
        };
    } catch (e) { return { guru:[], kelas:[], mapel:[], ruang:[], jadwal:[] }; }
}

function getAbsensi() {
    if (SYNC_CACHE.absensi.length > 0) return SYNC_CACHE.absensi;
    return JSON.parse(localStorage.getItem('sijab_absensi') || '[]');
}

function getUsers() {
    if (SYNC_CACHE.akun.length > 0) return SYNC_CACHE.akun;
    return JSON.parse(localStorage.getItem('sijab_users') || '[]');
}

function setUsersLocal(d) { localStorage.setItem('sijab_users', JSON.stringify(d)); }
function setAbsensiLocal(d) { localStorage.setItem('sijab_absensi', JSON.stringify(d)); }

// ============================================================
// UTILITAS
// ============================================================
function getTodayName() {
    return ['Ahad','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'][new Date().getDay()];
}
function getTodayISO() { return new Date().toISOString().split('T')[0]; }
function getTodayDisplay() {
    const b = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
    const n = new Date();
    return `${n.getDate()} ${b[n.getMonth()]} ${n.getFullYear()}`;
}

// ============================================================
// SESI
// ============================================================
function setSession(s) { sessionStorage.setItem('sijab_session', JSON.stringify(s)); }
function getSession() { try { return JSON.parse(sessionStorage.getItem('sijab_session')); } catch(e) { return null; } }
function logout() { sessionStorage.removeItem('sijab_session'); location.reload(); }

// ============================================================
// LOGIN & ROUTING
// ============================================================
async function handleLogin() {
    const u = document.getElementById('loginUser').value.trim();
    const p = document.getElementById('loginPass').value.trim();
    const err = document.getElementById('loginError');
    err.textContent = '⏳ Memeriksa...';

    await syncFromSheets();

    if (u === ADMIN_USER && p === ADMIN_PASS) {
        err.textContent = '';
        setSession({ role: 'admin' }); route(); return;
    }
    const user = getUsers().find(x => x.username === u && x.password === p);
    if (user) {
        err.textContent = '';
        setSession({ role: 'guru', nip: user.nip, nama: user.namaGuru, username: user.username });
        route(); return;
    }
    err.textContent = '❌ Username atau password salah!';
}

function route() {
    const s = getSession();
    document.getElementById('loginPage').style.display = s ? 'none' : 'flex';
    document.getElementById('adminPage').style.display = (s && s.role === 'admin') ? 'block' : 'none';
    document.getElementById('guruPage').style.display  = (s && s.role === 'guru')  ? 'block' : 'none';
    document.getElementById('kameraPage').style.display = 'none';
    if (s && s.role === 'admin') loadAdminData();
    if (s && s.role === 'guru')  loadGuruData();
}

// ============================================================
// ADMIN
// ============================================================
async function loadAdminData() {
    const data = getSijabData();
    const sel = document.getElementById('newNipSelect');
    
    if (data.guru.length === 0) {
        sel.innerHTML = '<option value="">⚠️ Data SIJAB kosong. Buka LAPTOP → klik "📤 Upload Data SIJAB ke Server", lalu di HP ini klik "🔄 Sync Data".</option>';
    } else {
        sel.innerHTML = '<option value="">-- Pilih Guru dari SIJAB (' + data.guru.length + ' guru) --</option>' +
            data.guru.map(g => `<option value="${g.nip}">${g.nama} (${g.nip})</option>`).join('');
    }

    document.getElementById('urlSource').textContent = '🔗 URL Terkunci (Default)';
    document.getElementById('urlSource').style.color = '#1b5e20';
    renderUserTable();
    renderAbsensiTable();
}

async function addUser() {
    const nip = document.getElementById('newNipSelect').value;
    const username = document.getElementById('newUser').value.trim();
    const password = document.getElementById('newPass').value.trim();
    if (!nip || !username || !password) return alert('Lengkapi semua field!');

    const g = getSijabData().guru.find(x => x.nip === nip);
    if (!g) return alert('Guru tidak ditemukan di SIJAB!');

    const btn = event.target;
    btn.disabled = true; btn.textContent = '⏳ Menyimpan...';

    const result = await apiPost('appendAkun', { username, password, nip, namaGuru: g.nama });
    
    if (result.ok) {
        SYNC_CACHE.akun.push({ username, password, nip, namaGuru: g.nama });
        setUsersLocal(SYNC_CACHE.akun);
        renderUserTable();
        alert('✅ Akun guru berhasil dibuat & tersimpan di server!');
    } else {
        alert('❌ Gagal: ' + (result.error || 'Unknown'));
    }
    btn.disabled = false; btn.textContent = '+ Tambah Akun Guru';
}

async function deleteUser(username) {
    if (!confirm('Hapus akun ' + username + '?')) return;
    const result = await apiPost('deleteAkun', { username });
    if (result.ok) {
        SYNC_CACHE.akun = SYNC_CACHE.akun.filter(u => u.username !== username);
        setUsersLocal(SYNC_CACHE.akun);
        renderUserTable();
        alert('✅ Akun dihapus dari server.');
    } else {
        alert('❌ Gagal: ' + (result.error || 'Unknown'));
    }
}

function renderUserTable() {
    const users = getUsers();
    document.querySelector('#userTable tbody').innerHTML = users.map(u => `
        <tr>
            <td><strong>${u.username}</strong></td>
            <td>${u.password}</td>
            <td>${u.namaGuru}</td>
            <td><button class="btn btn-danger btn-sm" onclick="deleteUser('${u.username}')">Hapus</button></td>
        </tr>`).join('') ||
        '<tr><td colspan="4" style="text-align:center;color:#999;">Belum ada akun guru</td></tr>';
}

function renderAbsensiTable() {
    const rows = getAbsensi().slice().reverse();
    document.getElementById('absensiCount').textContent = `(${rows.length} record dari server)`;
    document.querySelector('#absensiTable tbody').innerHTML = rows.map(r => `
        <tr>
            <td>${r.tanggal}</td><td>${r.nama}</td><td>${r.nip}</td>
            <td>${r.kelas}</td><td>${r.jam}</td><td>${r.keterangan}</td>
        </tr>`).join('') ||
        '<tr><td colspan="6" style="text-align:center;color:#999;">Belum ada data absensi di server</td></tr>';
}

async function testConnection() {
    const status = document.getElementById('testStatus');
    status.textContent = '⏳ Menguji koneksi...';
    status.style.color = '#555';
    const result = await apiPost('ping', {});
    if (result.ok) {
        status.textContent = '✅ Koneksi BERHASIL! Spreadsheet aktif.';
        status.style.color = '#28a745';
    } else {
        status.textContent = '❌ Gagal: ' + (result.error || 'Unknown');
        status.style.color = '#c62828';
    }
}

async function manualSync() {
    const btn = event.target;
    btn.disabled = true;
    btn.textContent = '⏳ Sync...';
    
    await syncFromSheets();
    
    if (document.getElementById('adminPage').style.display === 'block') {
        loadAdminData();
    } else if (document.getElementById('guruPage').style.display === 'block') {
        loadGuruData();
    }
    
    btn.disabled = false;
    btn.textContent = '🔄 Sync Data';
    
    const totalGuru = SYNC_CACHE.sijab ? SYNC_CACHE.sijab.guru.length : 0;
    
    if (totalGuru === 0) {
        alert(
            '⚠️ Sync berhasil, tapi data guru masih 0!\n\n' +
            'Ini berarti data SIJAB belum di-upload ke server.\n\n' +
            '🔧 Solusi:\n' +
            '1. Buka LAPTOP yang punya data SIJAB\n' +
            '2. Login admin di absensi.html\n' +
            '3. Klik tombol "📤 Upload Data SIJAB ke Server"\n' +
            '4. Setelah berhasil, kembali ke HP ini\n' +
            '5. Klik "🔄 Sync Data" lagi'
        );
    } else {
        alert(
            '✅ Sync selesai!\n\n' +
            '👨‍🏫 Guru: ' + totalGuru + '\n' +
            '👤 Akun: ' + SYNC_CACHE.akun.length + '\n' +
            '📝 Absensi: ' + SYNC_CACHE.absensi.length + '\n\n' +
            '🎉 Data sudah sinkron dengan server!'
        );
    }
}

async function uploadSijabToSheets() {
    const btn = event.target;
    
    const sijab = {
        guru:   JSON.parse(localStorage.getItem('guru')   || '[]'),
        kelas:  JSON.parse(localStorage.getItem('kelas')  || '[]'),
        mapel:  JSON.parse(localStorage.getItem('mapel')  || '[]'),
        ruang:  JSON.parse(localStorage.getItem('ruang')  || '[]'),
        jadwal: JSON.parse(localStorage.getItem('jadwal') || '[]')
    };
    
    if (sijab.guru.length === 0 && sijab.jadwal.length === 0) {
        alert(
            '⚠️ PERANGKAT INI TIDAK PUNYA DATA SIJAB!\n\n' +
            'Cara upload yang BENAR:\n' +
            '1️⃣ Buka aplikasi di LAPTOP tempat Anda input jadwal\n' +
            '2️⃣ Pastikan SIJAB utama sudah dibuka (data muncul)\n' +
            '3️⃣ Buka absensi.html di LAPTOP yang sama\n' +
            '4️⃣ Login admin → klik tombol ini lagi\n\n' +
            '💡 HP guru hanya perlu klik "🔄 Sync Data" saja.'
        );
        return;
    }
    
    btn.disabled = true; 
    btn.textContent = '⏳ Mengupload ' + sijab.guru.length + ' guru...';
    
    const result = await apiPost('saveSijab', sijab);
    
    if (result.ok) {
        SYNC_CACHE.sijab = sijab;
        alert(
            '✅ SUKSES UPLOAD KE SERVER!\n\n' +
            '📊 Ringkasan:\n' +
            '• Guru: ' + sijab.guru.length + '\n' +
            '• Kelas: ' + sijab.kelas.length + '\n' +
            '• Mapel: ' + sijab.mapel.length + '\n' +
            '• Ruangan: ' + sijab.ruang.length + '\n' +
            '• Jadwal: ' + sijab.jadwal.length + '\n\n' +
            '📱 Sekarang buka HP guru → klik "🔄 Sync Data"'
        );
    } else {
        alert('❌ Gagal: ' + (result.error || 'Unknown error'));
    }
    
    btn.disabled = false; 
    btn.textContent = '📤 Upload Data SIJAB ke Server';
}

// ============================================================
// EXPORT CSV
// ============================================================
function csvEscape(v) {
    v = String(v == null ? '' : v);
    return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}
function downloadCSV(filename, rows) {
    const csv = rows.map(r => r.map(csvEscape).join(',')).join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename; a.click();
}
function exportCSV1() {
    const rows = getAbsensi();
    const data = [['Tanggal','Nama Guru','NIP','Kelas','Jam Ke-','Keterangan','Foto','Waktu Masuk','Waktu Keluar','Lokasi']];
    rows.forEach(r => data.push([r.tanggal, r.nama, r.nip, r.kelas, r.jam, r.keterangan, r.foto ? 'ADA' : '', r.waktuAbsensi, r.waktuKeluar || '', r.lokasi]));
    downloadCSV('DATA1_Absensi.csv', data);
}
function exportCSV2() {
    const rows = getAbsensi();
    const map = {};
    rows.forEach(r => {
        if (!map[r.nip]) map[r.nip] = { nama: r.nama, total: 0, hadir: 0 };
        map[r.nip].total += (r.totalJam || 1);
        map[r.nip].hadir += 1;
    });
    const data = [['Nama','Total Jam','Tidak Hadir','Hadir']];
    Object.values(map).forEach(m => data.push([m.nama, m.total, 0, m.hadir]));
    downloadCSV('DATA2_Rekap.csv', data);
}

// ============================================================
// GURU
// ============================================================
function showGuruTab(tabId, el) {
    document.querySelectorAll('.guru-tab').forEach(t => t.classList.remove('active'));
    document.getElementById(tabId).classList.add('active');
    document.querySelectorAll('.bnav').forEach(t => t.classList.remove('active'));
    el.classList.add('active');
    if (tabId === 'tabRiwayat') renderRiwayatSemua();
    if (tabId === 'tabProfil') renderProfil();
}

function slotHariIni(nip) {
    const sj = getSijabData();
    return sj.jadwal.filter(j => j.guru === nip && j.hari === getTodayName()).sort((a,b) => parseInt(a.jam) - parseInt(b.jam));
}

function loadGuruData() {
    const s = getSession();
    document.getElementById('guruNameDisplay').textContent = s.nama.toUpperCase();
    document.getElementById('todayDate').textContent = getTodayDisplay();

    const slots = slotHariIni(s.nip);
    const status = document.getElementById('jadwalStatus');
    const btn = document.getElementById('btnMulaiAbsen');
    const list = document.getElementById('scheduleList');

    list.innerHTML = '';

    if (slots.length === 0) {
        status.textContent = 'Belum ada jadwal';
        status.className = 'no-jadwal';
        btn.disabled = true;
        btn.className = 'btn-absen';
        btn.textContent = 'Mulai Absen';
    } else {
        const waktu = WAKTU_MAP[String(slots[0].jam)];
        const keluar = WAKTU_MAP[String(slots[slots.length-1].jam)];
        status.textContent = `Hari ini Anda mengajar ${slots.length} jam — ${waktu.mulai} s/d ${keluar.selesai}`;
        status.className = 'has-jadwal';

        slots.forEach(j => {
            const m = getSijabData().mapel.find(x => x.kode === j.mapel);
            list.innerHTML += `<div class="schedule-item"><span>Jam ${j.jam} (${WAKTU_MAP[String(j.jam)].mulai}-${WAKTU_MAP[String(j.jam)].selesai})</span><span>${m ? m.nama : j.mapel} • ${j.kelas}</span></div>`;
        });

        const sudah = getAbsensi().find(r => String(r.nip) === String(s.nip) && r.tanggal === getTodayISO());
        if (sudah && sudah.waktuKeluar) {
            btn.disabled = true;
            btn.textContent = '✅ Sudah Absen Penuh';
            btn.className = 'btn-absen enabled';
        } else if (sudah) {
            btn.disabled = false;
            btn.textContent = 'Selesai Absen (Pulang)';
            btn.className = 'btn-absen enabled';
        } else {
            btn.disabled = false;
            btn.textContent = 'Mulai Absen';
            btn.className = 'btn-absen enabled';
        }
    }
    renderRiwayatHariIni();
}

function renderRiwayatHariIni() {
    const s = getSession();
    const rows = getAbsensi().filter(r => String(r.nip) === String(s.nip) && r.tanggal === getTodayISO());
    document.getElementById('riwayatHariIni').innerHTML = rows.length ? rows.map(riwCard).join('')
        : `<div class="empty-state">
            <svg width="120" height="100" viewBox="0 0 120 100">
                <rect x="20" y="40" width="80" height="50" rx="5" fill="#e0e0e0"/>
                <rect x="30" y="30" width="60" height="20" rx="3" fill="#f5f5f5" stroke="#bdbdbd" stroke-width="1"/>
                <circle cx="90" cy="25" r="12" fill="#e0e0e0"/>
                <circle cx="85" cy="25" r="2" fill="#9e9e9e"/>
                <circle cx="90" cy="25" r="2" fill="#9e9e9e"/>
                <circle cx="95" cy="25" r="2" fill="#9e9e9e"/>
            </svg>
            <p>Tidak ada data</p>
           </div>`;
}

function riwCard(r) {
    return `<div class="riw-card">
        <div class="top"><span>${r.kelas}</span><span>Jam ${r.jam}</span></div>
        <div class="row">Masuk: ${r.waktuAbsensi} ${r.waktuKeluar ? '| Pulang: ' + r.waktuKeluar : ''}</div>
        <div class="row">Keterangan: ${r.keterangan}</div>
    </div>`;
}

function renderRiwayatSemua() {
    const s = getSession();
    const rows = getAbsensi().filter(r => String(r.nip) === String(s.nip)).reverse();
    document.getElementById('riwayatSemua').innerHTML = rows.length ? rows.map(riwCard).join('')
        : `<div class="empty-state"><p>📭 Belum ada riwayat</p></div>`;
}

function renderProfil() {
    const s = getSession();
    const g = getSijabData().guru.find(x => x.nip === s.nip);
    document.getElementById('profilInfo').innerHTML = `
        <p><strong>Nama:</strong> ${s.nama}</p>
        <p><strong>NIP:</strong> ${s.nip}</p>
        <p><strong>Username:</strong> ${s.username}</p>
        <p><strong>Bidang Studi:</strong> ${g ? g.mapel.join(', ') : '-'}</p>
        <p style="margin-top:10px;"><button class="btn btn-outline btn-sm" onclick="manualSyncGuru()">🔄 Sync Data Terbaru</button></p>`;
}

async function manualSyncGuru() {
    await syncFromSheets();
    loadGuruData();
    alert('✅ Data terbaru sudah di-sync!');
}

// ============================================================
// KAMERA ABSEN (DIPERBAIKI)
// ============================================================
function mulaiAbsen() {
    const s = getSession();
    const slots = slotHariIni(s.nip);
    if (slots.length === 0) return alert('Tidak ada jadwal hari ini.');

    const sudah = getAbsensi().find(r => String(r.nip) === String(s.nip) && r.tanggal === getTodayISO());
    if (sudah && sudah.waktuKeluar) return alert('Absensi hari ini sudah lengkap.');

    selectedJadwal = slots[0];
    
    currentFoto = '';
    currentLokasi = '';
    document.getElementById('fotoPreview').style.display = 'none';
    document.getElementById('kameraPlaceholder').style.display = 'block';
    document.getElementById('ketInput').value = '';
    document.getElementById('syaratBox').style.display = 'none';
    document.getElementById('lokasiBox').style.display = 'none';
    document.getElementById('btnKirim').disabled = true;
    document.getElementById('btnKirim').className = 'btn-kirim';

    document.getElementById('kameraTitle').textContent = sudah ? 'Absen Pulang' : 'Mulai Absen';

    document.getElementById('guruPage').style.display = 'none';
    document.getElementById('kameraPage').style.display = 'block';

    setTimeout(() => { triggerKamera(); }, 300);
}

function triggerKamera() { document.getElementById('fotoInput').click(); }

// ✅ DIPERBAIKI: Tambah setTimeout untuk memastikan DOM terupdate
function handleFotoTaken(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(e) {
        currentFoto = e.target.result;
        document.getElementById('fotoPreview').src = currentFoto;
        document.getElementById('fotoPreview').style.display = 'block';
        document.getElementById('kameraPlaceholder').style.display = 'none';
        document.getElementById('syaratBox').style.display = 'block';
        ambilLokasi();
        // PENTING: Panggil checkCanSubmit setelah foto diproses
        setTimeout(checkCanSubmit, 200);
    };
    reader.readAsDataURL(file);
}

function ambilLokasi() {
    const lokasiBox = document.getElementById('lokasiBox');
    const lokasiText = document.getElementById('lokasiText');
    lokasiBox.style.display = 'block';
    lokasiText.textContent = '📍 Mengambil lokasi...';
    if (!navigator.geolocation) {
        lokasiText.textContent = '📍 GPS tidak didukung';
        currentLokasi = 'Lokasi tidak tersedia';
        checkCanSubmit(); return;
    }
    navigator.geolocation.getCurrentPosition(
        pos => {
            currentLokasi = `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`;
            lokasiText.textContent = `📍 ${currentLokasi}`;
            checkCanSubmit();
        },
        () => {
            lokasiText.textContent = '📍 Izin lokasi ditolak';
            currentLokasi = 'Lokasi tidak tersedia';
            checkCanSubmit();
        },
        { timeout: 10000, enableHighAccuracy: true }
    );
}

// ✅ DIPERBAIKI: Versi lebih robust dengan logging
function checkCanSubmit() {
    const ketInput = document.getElementById('ketInput');
    const btn = document.getElementById('btnKirim');
    
    if (!ketInput || !btn) {
        console.warn('checkCanSubmit: element tidak ditemukan');
        return;
    }
    
    const ket = ketInput.value.trim();
    
    console.log('checkCanSubmit:', { 
        currentFoto: currentFoto ? 'ADA (' + currentFoto.length + ' char)' : 'KOSONG', 
        ket: ket
    });
    
    if (currentFoto && ket.length > 0) {
        btn.disabled = false;
        btn.className = 'btn-kirim enabled';
        console.log('✅ Tombol Kirim AKTIF');
    } else {
        btn.disabled = true;
        btn.className = 'btn-kirim';
        if (!currentFoto) console.log('❌ Foto belum diambil');
        if (!ket) console.log('❌ Keterangan kosong');
    }
}

// ✅ FUNGSI BARU: Untuk tombol debug
function cekStatusManual() {
    const ket = document.getElementById('ketInput').value.trim();
    alert(
        '📊 Status Tombol Kirim:\n\n' +
        '📷 Foto: ' + (currentFoto ? '✅ ADA (' + currentFoto.length + ' karakter)' : '❌ KOSONG') + '\n' +
        '📝 Keterangan: ' + (ket ? '✅ "' + ket + '"' : '❌ KOSONG') + '\n\n' +
        (currentFoto && ket ? '✅ Tombol harusnya HIJAU (aktif)' : '❌ Tombol masih ABU-ABU (belum lengkap)')
    );
}

function kembaliKeBeranda() {
    document.getElementById('kameraPage').style.display = 'none';
    document.getElementById('guruPage').style.display = 'block';
}

async function kirimAbsensi() {
    const s = getSession();
    const ket = document.getElementById('ketInput').value.trim();
    if (!currentFoto) return alert('Foto wajib diambil!');
    if (!ket) return alert('Keterangan wajib diisi!');
    if (!selectedJadwal) return alert('Jadwal tidak ditemukan!');

    const btn = document.getElementById('btnKirim');
    btn.disabled = true; btn.textContent = '⏳ Mengirim ke server...';

    const now = new Date();
    const waktu = `${now.getHours().toString().padStart(2,'0')}:${now.getMinutes().toString().padStart(2,'0')}`;
    const slots = slotHariIni(s.nip);
    const sudah = getAbsensi().find(r => String(r.nip) === String(s.nip) && r.tanggal === getTodayISO());

    let result;
    if (sudah) {
        result = await apiPost('updateAbsensi', { id: sudah.id, waktuKeluar: waktu });
        if (result.ok) {
            sudah.waktuKeluar = waktu;
            setAbsensiLocal(getAbsensi());
            alert('✅ Absen pulang tersimpan di server!');
        } else {
            alert('❌ Gagal: ' + (result.error || 'Unknown'));
        }
    } else {
        const payload = {
            id: Date.now(),
            nip: s.nip, nama: s.nama,
            tanggal: getTodayISO(), hari: getTodayName(),
            kelas: selectedJadwal.kelas, jam: selectedJadwal.jam, mapel: selectedJadwal.mapel,
            totalJam: slots.length,
            waktuAbsensi: waktu, waktuKeluar: null,
            foto: currentFoto, keterangan: ket, lokasi: currentLokasi
        };
        result = await apiPost('appendAbsensi', payload);
        if (result.ok) {
            SYNC_CACHE.absensi.push(payload);
            setAbsensiLocal(SYNC_CACHE.absensi);
            alert('✅ Absensi masuk tersimpan & terkirim ke Google Sheets!');
        } else {
            alert('❌ Gagal: ' + (result.error || 'Unknown'));
        }
    }

    btn.disabled = false; btn.textContent = 'Kirim';
    kembaliKeBeranda();
    loadGuruData();
}

// ============================================================
// INIT
// ============================================================
window.addEventListener('load', async () => {
    await syncFromSheets();
    route();
});
