// ============================================================
// SIJAB ABSENSI - Versi Blok Jam + Rekap per Tingkatan
// PERBAIKAN: Hadir = Total Jam Mengajar + Anti Lock Timeout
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
let selectedBlok = null;
let SYNC_CACHE = { absensi: [], akun: [], sijab: null, lastSync: 0 };
let jadwalTimer = null;

// ============================================================
// OFFLINE QUEUE (untuk simpan data jika server sibuk)
// ============================================================
function getQueue() { return JSON.parse(localStorage.getItem('sijab_queue') || '[]'); }
function setQueue(d) { localStorage.setItem('sijab_queue', JSON.stringify(d)); }

// ============================================================
// NETWORK dengan RETRY + OFFLINE QUEUE
// ============================================================
async function apiPost(action, data, allowQueue) {
    const payload = Object.assign({ action: action }, data);
    const body = JSON.stringify(payload);
    const maxTry = 3;
    let lastErr = '';
    
    for (let i = 0; i < maxTry; i++) {
        try {
            const res = await fetch(SHEET_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: body,
                redirect: 'follow'
            });
            const result = await res.json();
            if (result.ok) return result;
            lastErr = result.error || 'Server sibuk';
        } catch (e) {
            lastErr = e.message;
        }
        await new Promise(r => setTimeout(r, 1500 * (i + 1)));
    }
    
    // Gagal setelah 3x → simpan ke queue (jika diizinkan)
    if (allowQueue) {
        const q = getQueue();
        q.push(payload);
        setQueue(q);
    }
    return { ok: false, error: lastErr, queued: allowQueue };
}

// Kirim ulang data yang tertahan di queue
async function flushQueue() {
    const q = getQueue();
    if (q.length === 0) return;
    console.log('📤 Mengirim ' + q.length + ' data tertahan...');
    for (let i = q.length - 1; i >= 0; i--) {
        try {
            const res = await fetch(SHEET_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify(q[i]),
                redirect: 'follow'
            });
            const result = await res.json();
            if (result.ok) {
                q.splice(i, 1);
                setQueue(q);
            }
        } catch (e) { break; }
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
// SYNC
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
// HELPER: Nama Kelas → Tingkatan
// ============================================================
function getTingkatanKelas(namaKelas) {
    const k = getSijabData().kelas.find(x => x.nama === namaKelas);
    return k ? (k.tingkatan || '-') : '-';
}

// ============================================================
// UTILITAS WAKTU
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
function waktuToMenit(waktuStr) {
    const [h, m] = waktuStr.split(':').map(Number);
    return h * 60 + m;
}
function currentTimeInMenit() {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
}
function formatWaktuSekarang() {
    const now = new Date();
    return `${now.getHours().toString().padStart(2,'0')}:${now.getMinutes().toString().padStart(2,'0')}:${now.getSeconds().toString().padStart(2,'0')}`;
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
            <td>${r.kelas}</td><td>${getTingkatanKelas(r.kelas)}</td>
            <td>${r.jam} (${r.totalJam || 1} jam)</td><td>${r.keterangan}</td>
        </tr>`).join('') ||
        '<tr><td colspan="7" style="text-align:center;color:#999;">Belum ada data absensi di server</td></tr>';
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
    const data = [['Tanggal','Nama Guru','NIP','Kelas','Tingkatan','Jam','Jumlah Jam','Keterangan','Foto','Waktu Masuk','Waktu Keluar','Lokasi']];
    rows.forEach(r => data.push([r.tanggal, r.nama, r.nip, r.kelas, getTingkatanKelas(r.kelas), r.jam, r.totalJam || 1, r.keterangan, r.foto ? 'ADA' : '', r.waktuAbsensi, r.waktuKeluar || '', r.lokasi]));
    downloadCSV('DATA1_Absensi.csv', data);
}

// ✅ DIPERBAIKI: Hadir = Total Jam Mengajar (bukan jumlah absen)
function exportCSV2() {
    const rows = getAbsensi();
    const TINGKATAN = ['MA', 'SMP', 'MTs'];
    
    TINGKATAN.forEach((t, i) => {
        const map = {};
        rows.forEach(r => {
            if (getTingkatanKelas(r.kelas) !== t) return;
            if (!map[r.nip]) map[r.nip] = { nama: r.nama, totalJam: 0, hadir: 0 };
            const jamMengajar = parseInt(r.totalJam) || 1;
            map[r.nip].totalJam += jamMengajar;
            map[r.nip].hadir += jamMengajar;
        });
        const data = [['Nama','Total Jam Mengajar','Tidak Hadir','Hadir (Jam)']];
        Object.values(map).forEach(m => data.push([m.nama, m.totalJam, 0, m.hadir]));
        setTimeout(() => downloadCSV('DATA2_' + t + '.csv', data), i * 600);
    });
    
    alert('✅ 3 file rekap diunduh:\n• DATA2_MA.csv\n• DATA2_SMP.csv\n• DATA2_MTs.csv\n\n💡 Kolom "Hadir" menunjukkan TOTAL JAM MENGAJAR.');
}

// ============================================================
// GURU - BLOK JAM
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
    return sj.jadwal
        .filter(j => j.guru === nip && j.hari === getTodayName())
        .sort((a,b) => parseInt(a.jam) - parseInt(b.jam));
}

function groupSlots(slots) {
    const groups = [];
    slots.forEach(j => {
        const last = groups[groups.length - 1];
        if (last &&
            last.kelas === j.kelas &&
            last.mapel === j.mapel &&
            last.ruang === j.ruang &&
            parseInt(j.jam) === last.jamAkhir + 1) {
            last.jamAkhir = parseInt(j.jam);
            last.jamList.push(String(j.jam));
            last.totalJam++;
            last.ids.push(j.id);
        } else {
            groups.push({
                guru: j.guru, kelas: j.kelas, mapel: j.mapel, ruang: j.ruang, hari: j.hari,
                jamMulai: parseInt(j.jam), jamAkhir: parseInt(j.jam),
                jamList: [String(j.jam)], totalJam: 1, ids: [j.id]
            });
        }
    });
    return groups;
}

function blokHariIni(nip) {
    return groupSlots(slotHariIni(nip));
}

function cekStatusBlok(blok) {
    const wMulai = WAKTU_MAP[String(blok.jamMulai)];
    const wSelesai = WAKTU_MAP[String(blok.jamAkhir)];
    if (!wMulai || !wSelesai) return { status: 'error', badge: 'ERROR', badgeClass: 'status-badge-belum', pesan: 'Waktu tidak valid' };
    
    const mulai = waktuToMenit(wMulai.mulai);
    const selesai = waktuToMenit(wSelesai.selesai);
    const sekarang = currentTimeInMenit();
    const rentang = `Jam ${blok.jamMulai}${blok.totalJam > 1 ? '-' + blok.jamAkhir : ''} (${wMulai.mulai} - ${wSelesai.selesai})`;
    
    if (sekarang < mulai) {
        const sisa = mulai - sekarang;
        return { status: 'belum', badge: 'BELUM', badgeClass: 'status-badge-belum', pesan: `⏳ Belum waktunya (${sisa} menit lagi)` };
    } else if (sekarang >= mulai && sekarang <= selesai) {
        return { status: 'terbuka', badge: 'ABSEN SEKARANG', badgeClass: 'status-badge-terbuka', pesan: `🟢 TERBUKA ${rentang}` };
    } else {
        return { status: 'lewat', badge: 'SUDAH LEWAT', badgeClass: 'status-badge-lewat', pesan: `🔴 Sudah berakhir (selesai ${wSelesai.selesai})` };
    }
}

function sudahAbsenBlok(blok, nip) {
    const jamKey = blok.jamList.join('-');
    return getAbsensi().find(r =>
        String(r.nip) === String(nip) &&
        r.tanggal === getTodayISO() &&
        r.kelas === blok.kelas &&
        (String(r.jam) === jamKey || String(r.jamMulai) === String(blok.jamMulai))
    );
}

function renderDaftarJadwal() {
    const s = getSession();
    if (!s) return;
    
    const bloks = blokHariIni(s.nip);
    const container = document.getElementById('daftarJadwal');
    
    if (bloks.length === 0) {
        container.innerHTML = `
            <div class="empty-jadwal">
                <div class="icon">📭</div>
                <p>Tidak ada jadwal mengajar hari ini</p>
                <p style="font-size:12px; margin-top:8px;">${getTodayName()}, ${getTodayDisplay()}</p>
            </div>
        `;
        return;
    }
    
    let html = '';
    bloks.forEach((b, idx) => {
        const m = getSijabData().mapel.find(x => x.kode === b.mapel);
        const mapelNama = m ? m.nama : b.mapel;
        const wMulai = WAKTU_MAP[String(b.jamMulai)];
        const wSelesai = WAKTU_MAP[String(b.jamAkhir)];
        const absenRecord = sudahAbsenBlok(b, s.nip);
        
        const jamLabel = b.totalJam > 1 
            ? `Jam ke-${b.jamMulai} s/d ${b.jamAkhir}` 
            : `Jam ke-${b.jamMulai}`;
        const jamBadge = b.totalJam > 1 
            ? `<span class="badge-jumlah">${b.totalJam} jam</span>` 
            : '';
        
        let statusClass, statusInfo, btnClass, btnText, btnDisabled, btnOnclick;
        
        if (absenRecord) {
            statusClass = 'status-sudah';
            statusInfo = { badge: '✅ SUDAH ABSEN', badgeClass: 'status-badge-sudah' };
            btnClass = 'sudah';
            btnText = `✅ Sudah Absen (${b.totalJam} jam tercatat)`;
            btnDisabled = 'disabled';
            btnOnclick = '';
        } else {
            statusInfo = cekStatusBlok(b);
            statusClass = `status-${statusInfo.status}`;
            if (statusInfo.status === 'terbuka') {
                btnClass = 'terbuka';
                btnText = `📸 MULAI ABSEN (${b.totalJam} jam)`;
                btnDisabled = '';
                btnOnclick = `onclick="mulaiAbsenBlok(${idx})"`;
            } else if (statusInfo.status === 'belum') {
                btnClass = 'belum';
                btnText = `🔒 ${statusInfo.pesan}`;
                btnDisabled = 'disabled';
                btnOnclick = '';
            } else {
                btnClass = 'lewat';
                btnText = `🔒 ${statusInfo.pesan}`;
                btnDisabled = 'disabled';
                btnOnclick = '';
            }
        }
        
        html += `
            <div class="jadwal-item ${statusClass}" id="blok-${idx}">
                <div class="jadwal-item-header">
                    <div class="jadwal-item-jam">${jamLabel} ${jamBadge}</div>
                    <div class="jadwal-item-status ${statusInfo.badgeClass}">${statusInfo.badge}</div>
                </div>
                <div class="jadwal-item-detail">
                    <div class="jadwal-item-mapel">${mapelNama}</div>
                    <div class="jadwal-item-kelas">🏫 ${b.kelas}</div>
                </div>
                <div class="jadwal-item-waktu">🕐 ${wMulai.mulai} - ${wSelesai.selesai} &nbsp;•&nbsp; Total ${b.totalJam} jam</div>
                <button class="btn-absen-jadwal ${btnClass}" ${btnDisabled} ${btnOnclick}>${btnText}</button>
            </div>
        `;
    });
    
    container.innerHTML = html;
}

function startJadwalTimer() {
    if (jadwalTimer) clearInterval(jadwalTimer);
    function updateJam() {
        const jamEl = document.getElementById('jamSekarang');
        if (jamEl) jamEl.textContent = formatWaktuSekarang();
    }
    updateJam();
    jadwalTimer = setInterval(() => {
        updateJam();
        if (document.getElementById('tabBeranda') && document.getElementById('tabBeranda').classList.contains('active')) {
            renderDaftarJadwal();
        }
    }, 1000);
}

function stopJadwalTimer() {
    if (jadwalTimer) { clearInterval(jadwalTimer); jadwalTimer = null; }
}

function loadGuruData() {
    const s = getSession();
    document.getElementById('guruNameDisplay').textContent = s.nama.toUpperCase();
    document.getElementById('todayDate').textContent = getTodayDisplay();
    renderDaftarJadwal();
    startJadwalTimer();
    renderRiwayatHariIni();
}

function mulaiAbsenBlok(idx) {
    const s = getSession();
    const bloks = blokHariIni(s.nip);
    const blok = bloks[idx];
    if (!blok) return alert('Blok jadwal tidak ditemukan!');

    const statusInfo = cekStatusBlok(blok);
    if (statusInfo.status !== 'terbuka') {
        return alert('⚠️ Waktu absensi tidak tersedia!\n\n' + statusInfo.pesan);
    }

    selectedBlok = blok;
    
    const m = getSijabData().mapel.find(x => x.kode === blok.mapel);
    const wMulai = WAKTU_MAP[String(blok.jamMulai)];
    const wSelesai = WAKTU_MAP[String(blok.jamAkhir)];
    
    document.getElementById('infoMapel').textContent = m ? m.nama : blok.mapel;
    document.getElementById('infoKelas').textContent = blok.kelas;
    document.getElementById('infoJam').textContent = blok.totalJam > 1 
        ? `Jam ke-${blok.jamMulai} s/d ${blok.jamAkhir} (${blok.totalJam} jam)` 
        : `Jam ke-${blok.jamMulai}`;
    document.getElementById('infoWaktu').textContent = `${wMulai.mulai} - ${wSelesai.selesai}`;
    
    currentFoto = '';
    currentLokasi = '';
    document.getElementById('fotoPreview').style.display = 'none';
    document.getElementById('kameraPlaceholder').style.display = 'block';
    document.getElementById('ketInput').value = '';
    document.getElementById('syaratBox').style.display = 'none';
    document.getElementById('lokasiBox').style.display = 'none';
    document.getElementById('btnKirim').disabled = true;
    document.getElementById('btnKirim').className = 'btn-kirim';
    document.getElementById('kameraTitle').textContent = `Absen: ${blok.kelas} (${blok.totalJam} jam)`;
    
    document.getElementById('guruPage').style.display = 'none';
    document.getElementById('kameraPage').style.display = 'block';
    
    stopJadwalTimer();
    setTimeout(() => { triggerKamera(); }, 300);
}

function mulaiAbsen() {
    const s = getSession();
    const bloks = blokHariIni(s.nip);
    const idxTerbuka = bloks.findIndex(b => cekStatusBlok(b).status === 'terbuka' && !sudahAbsenBlok(b, s.nip));
    if (idxTerbuka === -1) return alert('Tidak ada jadwal yang sedang berlangsung.');
    mulaiAbsenBlok(idxTerbuka);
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
    const jamTampil = (r.totalJam && r.totalJam > 1) ? `${r.jam} (${r.totalJam} jam)` : `${r.jam} (1 jam)`;
    return `<div class="riw-card">
        <div class="top"><span>${r.kelas}</span><span>Jam ${jamTampil}</span></div>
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
// KAMERA ABSEN
// ============================================================
function triggerKamera() { document.getElementById('fotoInput').click(); }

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

function checkCanSubmit() {
    const ketInput = document.getElementById('ketInput');
    const btn = document.getElementById('btnKirim');
    if (!ketInput || !btn) return;
    const ket = ketInput.value.trim();
    if (currentFoto && ket.length > 0) {
        btn.disabled = false; btn.className = 'btn-kirim enabled';
    } else {
        btn.disabled = true; btn.className = 'btn-kirim';
    }
}

function kembaliKeBeranda() {
    document.getElementById('kameraPage').style.display = 'none';
    document.getElementById('guruPage').style.display = 'block';
    startJadwalTimer();
    renderDaftarJadwal();
}

// ✅ DIPERBAIKI: Simpan lokal dulu, kirim dengan retry + queue
async function kirimAbsensi() {
    const s = getSession();
    const ket = document.getElementById('ketInput').value.trim();
    if (!currentFoto) return alert('Foto wajib diambil!');
    if (!ket) return alert('Keterangan wajib diisi!');
    if (!selectedBlok) return alert('Jadwal tidak ditemukan!');

    const statusInfo = cekStatusBlok(selectedBlok);
    if (statusInfo.status !== 'terbuka') {
        return alert('⚠️ Waktu absensi sudah berakhir!\n\n' + statusInfo.pesan);
    }

    const btn = document.getElementById('btnKirim');
    btn.disabled = true; btn.textContent = '⏳ Mengirim ke server...';

    const now = new Date();
    const waktu = `${now.getHours().toString().padStart(2,'0')}:${now.getMinutes().toString().padStart(2,'0')}`;
    const b = selectedBlok;

    const payload = {
        id: Date.now(),
        nip: s.nip, nama: s.nama,
        tanggal: getTodayISO(), hari: getTodayName(),
        kelas: b.kelas, jam: b.jamList.join('-'), jamList: b.jamList,
        jamMulai: b.jamMulai, jamAkhir: b.jamAkhir,
        mapel: b.mapel, ruang: b.ruang, totalJam: b.totalJam,
        waktuAbsensi: waktu, waktuKeluar: null,
        foto: currentFoto, keterangan: ket, lokasi: currentLokasi
    };

    // ✅ Simpan lokal DULU agar tidak hilang
    const rows = getAbsensi();
    rows.push(payload);
    setAbsensiLocal(rows);
    SYNC_CACHE.absensi = rows;

    // ✅ Kirim dengan retry + queue (allowQueue = true)
    const result = await apiPost('appendAbsensi', payload, true);

    btn.disabled = false; btn.textContent = 'Kirim';

    if (result.ok) {
        alert(`✅ Absensi TERKIRIM!\n\n📚 ${b.mapel}\n🏫 ${b.kelas}\n🕐 Jam ${payload.jam}\n📝 ${b.totalJam} jam tercatat`);
    } else {
        alert(`✅ Absensi TERSIMPAN (offline).\nServer sedang sibuk, data akan dikirim otomatis saat terhubung.\n\n📝 ${b.totalJam} jam tercatat`);
    }

    kembaliKeBeranda();
}

// ============================================================
// INIT
// ============================================================
window.addEventListener('load', async () => {
    await syncFromSheets();
    await flushQueue();          // ✅ kirim data tertahan
    route();
});
window.addEventListener('online', flushQueue);   // ✅ saat internet pulih
window.addEventListener('beforeunload', () => { stopJadwalTimer(); });
