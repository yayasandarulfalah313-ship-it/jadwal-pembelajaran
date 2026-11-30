// ========== DATA STORE & CONFIG ==========
const waktuMap = { '1':'7:30-8:10','2':'8:10-8:50','3':'8:50-9:30','4':'9:30-10:10','5':'10:20-11:00','6':'11:00-11:40','7':'11:40-12:20','8':'12:40-13:20' };
const hariList = ['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Ahad'];
const HARI_AKTIF = ['Senin','Selasa','Rabu','Kamis','Sabtu','Ahad'];
const tingkatanList = ['SMP', 'MTs', 'MA'];

// URL Apps Script untuk auto-sync ke Google Sheets
const ABSENSI_SHEET_URL = 'https://script.google.com/macros/s/AKfycby7a3bXA2LhVoJzecRgQc3_qfWVk-EWRLl5hrfvMjtnM8tF1Br5KDEg3LxqD-ozo7VaNA/exec';

let data = {
    guru: JSON.parse(localStorage.getItem('guru') || '[]'),
    kelas: JSON.parse(localStorage.getItem('kelas') || '[]'),
    mapel: JSON.parse(localStorage.getItem('mapel') || '[]'),
    ruang: JSON.parse(localStorage.getItem('ruang') || '[]'),
    jadwal: JSON.parse(localStorage.getItem('jadwal') || '[]')
};
let logoSettings = JSON.parse(localStorage.getItem('logoSettings') || '{"src":"","size":100}');
let currentCetakMode = 'guru';
let autoSyncTimer = null;

// ========== VARIABEL EDIT JADWAL ==========
let editMode = false;
let editGroupIds = [];
let currentEditGroups = {};

// ========== SAVE + AUTO-SYNC ==========
function save() {
    try {
        Object.keys(data).forEach(k => localStorage.setItem(k, JSON.stringify(data[k])));
        updateStats();
        scheduleAutoSync();
    } catch (e) {
        console.error('❌ Error save:', e);
        alert('⚠️ Gagal menyimpan: ' + e.message);
    }
}

function scheduleAutoSync() {
    clearTimeout(autoSyncTimer);
    autoSyncTimer = setTimeout(autoSyncToSheets, 3000);
}

async function autoSyncToSheets() {
    if (!data.guru || data.guru.length === 0) return;
    const ind = document.getElementById('syncIndicator');
    if (ind) { ind.textContent = '⏳ Sync...'; ind.style.color = '#FF9800'; }
    try {
        const res = await fetch(ABSENSI_SHEET_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
                action: 'saveSijab',
                guru: data.guru, kelas: data.kelas, mapel: data.mapel,
                ruang: data.ruang, jadwal: data.jadwal
            }),
            redirect: 'follow'
        });
        const r = await res.json();
        if (ind) {
            if (r.ok) { ind.textContent = '✅ Sync ke Sheets'; ind.style.color = '#4CAF50'; }
            else { ind.textContent = '❌ Sync gagal'; ind.style.color = '#f44336'; }
        }
    } catch (e) {
        if (ind) { ind.textContent = '❌ Sync error'; ind.style.color = '#f44336'; }
    }
}

function manualSyncSIJAB() { autoSyncToSheets(); }

// ========== RESTORE DARI GOOGLE SHEETS ==========
async function restoreFromSheets() {
    if (!confirm('📥 Restore data SIJAB dari Google Sheets?\n\nData lokal saat ini akan DITIMPA dengan data server.')) return;
    try {
        const res = await fetch(ABSENSI_SHEET_URL + '?action=getSijab', { redirect: 'follow' });
        const result = await res.json();
        if (!result.ok || !result.data) {
            return alert('❌ Gagal ambil data dari server: ' + (result.error || 'Data kosong'));
        }
        const d = result.data;
        if ((d.guru?.length || 0) === 0 && (d.jadwal?.length || 0) === 0) {
            return alert('⚠️ Data di server juga kosong! Silakan input data baru di SIJAB.');
        }
        data.guru   = d.guru   || [];
        data.kelas  = d.kelas  || [];
        data.mapel  = d.mapel  || [];
        data.ruang  = d.ruang  || [];
        data.jadwal = d.jadwal || [];
        save();
        renderAll();
        alert('✅ Data berhasil di-restore dari Google Sheets!\n\n• Guru: ' + data.guru.length + '\n• Kelas: ' + data.kelas.length + '\n• Mapel: ' + data.mapel.length + '\n• Jadwal: ' + data.jadwal.length);
    } catch (e) {
        alert('❌ Error: ' + e.message);
    }
}

// ========== UTILS ==========
function hexToRgba(hex, a) {
    const h = hex.replace('#','');
    const r = parseInt(h.substring(0,2),16), g = parseInt(h.substring(2,4),16), b = parseInt(h.substring(4,6),16);
    return `rgba(${r},${g},${b},${a})`;
}
function getTingkatanKelas(namaKelas) {
    const k = data.kelas.find(x => x.nama === namaKelas);
    return k ? k.tingkatan : '';
}

// ========== LOGO ==========
function uploadLogo(e) {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => { logoSettings.src = ev.target.result; localStorage.setItem('logoSettings', JSON.stringify(logoSettings)); applyLogo(); alert('✅ Logo berhasil diupload!'); };
    reader.readAsDataURL(file);
}
function hapusLogo() { if (confirm('Hapus logo?')) { logoSettings.src = ''; localStorage.setItem('logoSettings', JSON.stringify(logoSettings)); applyLogo(); } }
function saveLogoSettings() { logoSettings.size = parseInt(document.getElementById('logoSize').value) || 100; localStorage.setItem('logoSettings', JSON.stringify(logoSettings)); applyLogo(); }
function applyLogo() {
    const hasLogo = logoSettings.src && logoSettings.src.length > 10;
    const preview = document.getElementById('logoPreview'), placeholder = document.getElementById('logoPlaceholder'), btnHapus = document.getElementById('btnHapusLogo');
    if (preview) {
        if (hasLogo) { preview.src = logoSettings.src; preview.style.display = 'block'; if(placeholder) placeholder.style.display = 'none'; if(btnHapus) btnHapus.style.display = 'inline-block'; }
        else { preview.style.display = 'none'; if(placeholder) placeholder.style.display = 'block'; if(btnHapus) btnHapus.style.display = 'none'; }
    }
    const sidebarLogo = document.getElementById('sidebarLogo');
    if (sidebarLogo) { if (hasLogo) { sidebarLogo.src = logoSettings.src; sidebarLogo.style.display = 'block'; } else { sidebarLogo.style.display = 'none'; } }
    const pdfLogo = document.getElementById('pdfLogo');
    const logoPlaceholderPDF = document.getElementById('logoPlaceholderPDF');
    if (pdfLogo) {
        if (hasLogo) { pdfLogo.src = logoSettings.src; pdfLogo.style.display = 'block'; pdfLogo.style.width = logoSettings.size+'px'; pdfLogo.style.height = logoSettings.size+'px'; if(logoPlaceholderPDF) logoPlaceholderPDF.style.display = 'none'; }
        else { pdfLogo.style.display = 'none'; if(logoPlaceholderPDF) { logoPlaceholderPDF.style.display = 'block'; logoPlaceholderPDF.style.width = logoSettings.size+'px'; logoPlaceholderPDF.style.height = logoSettings.size+'px'; } }
    }
    const sizeEl = document.getElementById('logoSize');
    if (sizeEl) sizeEl.value = logoSettings.size;
}

// ========== NAVIGATION ==========
function showPage(id, el) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById(id).classList.add('active');
    document.querySelectorAll('.menu li').forEach(m => m.classList.remove('active'));
    el.classList.add('active');
    const titles = {dashboard:'📊 Dashboard', master:'🗂️ Data Master', input:'✏️ Input Jadwal', view:'👁️ Lihat Jadwal', matrix:'📅 Matriks Jadwal', cetak:'🖨️ Cetak Roster PDF', logo:'🏷️ Logo & Kop', settings:'⚙️ Pengaturan'};
    document.getElementById('pageTitle').innerText = titles[id];
    if (id === 'view') initView();
    if (id === 'matrix') initMatrix();
    if (id === 'input' || id === 'cetak') refreshDropdowns();
    if (id === 'logo') applyLogo();
}
function showTab(id, el) {
    document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
    document.getElementById(id).classList.add('active');
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    el.classList.add('active');
}
function showTabCetak(id, el) {
    document.querySelectorAll('.tab-content-cetak').forEach(t => t.classList.remove('active'));
    document.getElementById(id).classList.add('active');
    document.querySelectorAll('#cetak .tabs .tab').forEach(t => t.classList.remove('active'));
    el.classList.add('active');
    currentCetakMode = id === 'cetakGuru' ? 'guru' : 'kelas';
    document.getElementById('tabelRosterCetak').innerHTML = '';
    document.getElementById('btnDownloadGuru').disabled = true;
    document.getElementById('btnDownloadKelas').disabled = true;
    document.getElementById('pdfJudul').innerText = 'GURU PON-PES DDI MATTOANGING';
    document.getElementById('pdfFooterText').innerText = 'ROSTER GURU PON-PES DDI MATTOANGING TAHUN PELAJARAN 2026-2027';
    document.getElementById('pdfTeacherLine').innerHTML = 'Teacher: <span style="text-decoration: underline; font-weight: bold;">...................................................</span>';
}

// ========== MASTER: MAPEL ==========
function tambahMapel() {
    const kode = document.getElementById('mapelKode').value.trim(), nama = document.getElementById('mapelNama').value.trim(), warna = document.getElementById('mapelWarna').value;
    if (!kode || !nama) return alert('Lengkapi data mapel!');
    if (data.mapel.find(m => m.kode === kode)) return alert('Kode mapel sudah ada!');
    data.mapel.push({kode, nama, warna}); save(); renderMapel(); refreshDropdowns();
    document.getElementById('mapelKode').value = ''; document.getElementById('mapelNama').value = '';
}
function renderMapel() {
    document.getElementById('tblMapel').innerHTML = data.mapel.map((m,i) => `
        <tr><td><strong>${m.kode}</strong></td><td>${m.nama}</td>
        <td><span style="display:inline-block;width:30px;height:20px;background:${m.warna};border-radius:4px;vertical-align:middle;"></span> ${m.warna}</td>
        <td><button class="btn btn-danger btn-sm" onclick="hapusMapel(${i})">Hapus</button></td></tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:#999;">Belum ada data</td></tr>';
}
function hapusMapel(i) { if(confirm('Hapus?')){data.mapel.splice(i,1); save(); renderMapel(); refreshDropdowns();} }

// ========== MASTER: GURU ==========
function tambahGuru() {
    const nip = document.getElementById('guruNip').value.trim(), nama = document.getElementById('guruNama').value.trim();
    const mapel = Array.from(document.getElementById('guruMapel').selectedOptions).map(o => o.value);
    if (!nip || !nama) return alert('Lengkapi NIP dan Nama!');
    if (mapel.length === 0) return alert('Pilih minimal 1 Mapel!');
    if (data.guru.find(g => g.nip === nip)) return alert('NIP sudah terdaftar!');
    data.guru.push({nip, nama, mapel}); save(); renderGuru(); refreshDropdowns(); resetFormGuru();
    alert('✅ Guru "' + nama + '" tersimpan & auto-sync ke Sheets!');
}
function editGuru(nip) {
    const guru = data.guru.find(g => g.nip === nip); if (!guru) return;
    document.getElementById('guruNip').value = guru.nip; document.getElementById('guruNip').readOnly = true;
    document.getElementById('guruNama').value = guru.nama; document.getElementById('formGuruTitle').innerText = 'Edit Data Guru';
    const mapelSelect = document.getElementById('guruMapel');
    const mapelList = Array.isArray(guru.mapel) ? guru.mapel : [guru.mapel];
    Array.from(mapelSelect.options).forEach(o => o.selected = false);
    mapelList.forEach(kode => { const o = mapelSelect.querySelector(`option[value="${kode}"]`); if (o) o.selected = true; });
    const btn = document.getElementById('btnSimpanGuru');
    btn.innerText = '💾 Simpan Perubahan'; btn.className = 'btn btn-primary'; btn.setAttribute('onclick','updateGuru()');
    document.getElementById('btnBatalGuru').style.display = 'inline-block';
}
function updateGuru() {
    const nip = document.getElementById('guruNip').value.trim(), nama = document.getElementById('guruNama').value.trim();
    const mapel = Array.from(document.getElementById('guruMapel').selectedOptions).map(o => o.value);
    if (!nip || !nama) return alert('Lengkapi data!');
    if (mapel.length === 0) return alert('Pilih minimal 1 Mapel!');
    const idx = data.guru.findIndex(g => g.nip === nip);
    if (idx !== -1) { data.guru[idx] = {nip, nama, mapel}; save(); renderGuru(); refreshDropdowns(); resetFormGuru(); alert('✅ Diperbarui & tersinkron!'); }
}
function resetFormGuru() {
    document.getElementById('guruNip').value = ''; document.getElementById('guruNip').readOnly = false;
    document.getElementById('guruNama').value = ''; document.getElementById('guruMapel').selectedIndex = -1;
    document.getElementById('formGuruTitle').innerText = 'Tambah Guru';
    const btn = document.getElementById('btnSimpanGuru');
    btn.innerText = '+ Tambah Guru'; btn.className = 'btn btn-success'; btn.setAttribute('onclick','tambahGuru()');
    document.getElementById('btnBatalGuru').style.display = 'none';
}
function renderGuru() {
    document.getElementById('tblGuru').innerHTML = data.guru.map((g,i) => {
        const mapelList = Array.isArray(g.mapel) ? g.mapel : [g.mapel];
        const badges = mapelList.map(kode => { const m = data.mapel.find(x => x.kode === kode); return `<span class="badge" style="background:${m?m.warna:'#999'}">${m?m.nama:kode}</span>`; }).join('');
        return `<tr><td>${g.nip}</td><td><strong>${g.nama}</strong></td><td>${badges}</td>
        <td><button class="btn btn-primary btn-sm" onclick="editGuru('${g.nip}')">✏️ Edit</button> <button class="btn btn-danger btn-sm" onclick="hapusGuru(${i})">🗑️ Hapus</button></td></tr>`;
    }).join('') || '<tr><td colspan="4" style="text-align:center;color:#999;">Belum ada data</td></tr>';
}
function hapusGuru(i) { if(confirm('Hapus?')){data.guru.splice(i,1); save(); renderGuru(); refreshDropdowns();} }

// ========== MASTER: KELAS ==========
function tambahKelas() {
    const tingkatan = document.getElementById('kelasTingkatan').value;
    const nama = document.getElementById('kelasNama').value.trim();
    const wali = document.getElementById('kelasWali').value;
    const kap = document.getElementById('kelasKap').value;
    if (!nama || !wali) return alert('Lengkapi data kelas!');
    if (data.kelas.find(k => k.nama === nama)) return alert('Nama kelas sudah ada!');
    data.kelas.push({nama, wali, kap, tingkatan}); save(); renderKelas(); refreshDropdowns();
    document.getElementById('kelasNama').value = ''; document.getElementById('kelasKap').value = '';
    alert('✅ Kelas "' + nama + '" tersimpan & auto-sync!');
}
function renderKelas() {
    document.getElementById('tblKelas').innerHTML = data.kelas.map((k,i) => { 
        const g = data.guru.find(x => x.nip === k.wali); 
        return `<tr><td><span class="badge badge-tingkatan">${k.tingkatan || '-'}</span></td><td><strong>${k.nama}</strong></td><td>${g?g.nama:'-'}</td><td>${k.kap||'-'} siswa</td><td><button class="btn btn-danger btn-sm" onclick="hapusKelas(${i})">Hapus</button></td></tr>`; 
    }).join('') || '<tr><td colspan="5" style="text-align:center;color:#999;">Belum ada data</td></tr>';
}
function hapusKelas(i) { if(confirm('Hapus?')){data.kelas.splice(i,1); save(); renderKelas(); refreshDropdowns();} }

function tambahRuang() {
    const kode = document.getElementById('ruangKode').value.trim(), nama = document.getElementById('ruangNama').value.trim(), kap = document.getElementById('ruangKap').value;
    if (!kode || !nama) return alert('Lengkapi data!');
    if (data.ruang.find(r => r.kode === kode)) return alert('Kode sudah ada!');
    data.ruang.push({kode, nama, kap}); save(); renderRuang(); refreshDropdowns();
    document.getElementById('ruangKode').value = ''; document.getElementById('ruangNama').value = ''; document.getElementById('ruangKap').value = '';
}
function renderRuang() {
    document.getElementById('tblRuang').innerHTML = data.ruang.map((r,i) => `<tr><td><strong>${r.kode}</strong></td><td>${r.nama}</td><td>${r.kap||'-'} orang</td><td><button class="btn btn-danger btn-sm" onclick="hapusRuang(${i})">Hapus</button></td></tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:#999;">Belum ada data</td></tr>';
}
function hapusRuang(i) { if(confirm('Hapus?')){data.ruang.splice(i,1); save(); renderRuang(); refreshDropdowns();} }

// ========== DROPDOWN ==========
function refreshDropdowns() {
    const gm = document.getElementById('guruMapel'); if (gm) gm.innerHTML = data.mapel.map(m => `<option value="${m.kode}">${m.nama}</option>`).join('');
    const kw = document.getElementById('kelasWali'); if (kw) kw.innerHTML = '<option value="">-- Pilih Wali --</option>' + data.guru.map(g => `<option value="${g.nip}">${g.nama}</option>`).join('');
    const jg = document.getElementById('jGuru'); if (jg) jg.innerHTML = '<option value="">-- Pilih Guru --</option>' + data.guru.map(g => `<option value="${g.nip}">${g.nama}</option>`).join('');
    const jm = document.getElementById('jMapel'); if (jm) jm.innerHTML = '<option value="">-- Pilih Mapel --</option>' + data.mapel.map(m => `<option value="${m.kode}">${m.nama}</option>`).join('');
    const jr = document.getElementById('jRuang'); if (jr) jr.innerHTML = '<option value="">-- Pilih Ruangan --</option>' + data.ruang.map(r => `<option value="${r.kode}">${r.nama}</option>`).join('');
    filterInputByTingkatan();
    const cg = document.getElementById('cetakGuruSelect'); if (cg) cg.innerHTML = '<option value="">-- Pilih Guru --</option>' + data.guru.map(g => `<option value="${g.nip}">${g.nama}</option>`).join('');
    filterKelasCetak();
}
function filterInputByTingkatan() {
    const tingkatan = document.getElementById('jTingkatan')?.value;
    let filteredKelas = data.kelas;
    if (tingkatan) filteredKelas = data.kelas.filter(k => k.tingkatan === tingkatan);
    document.getElementById('jKelas').innerHTML = '<option value="">-- Pilih Kelas --</option>' + filteredKelas.map(k => `<option value="${k.nama}">${k.nama} (${k.tingkatan})</option>`).join('');
}
function filterKelasCetak() {
    const tingkatan = document.getElementById('cetakTingkatanKelas')?.value;
    let filteredKelas = data.kelas;
    if (tingkatan) filteredKelas = data.kelas.filter(k => k.tingkatan === tingkatan);
    document.getElementById('cetakKelasSelect').innerHTML = '<option value="">-- Pilih Kelas --</option>' + filteredKelas.map(k => `<option value="${k.nama}">${k.nama} (${k.tingkatan})</option>`).join('');
}

// ========== JADWAL ==========
function tambahJadwal() {
    if (editMode) {
        return alert('⚠️ Anda sedang dalam mode Edit. Klik "Batal Edit" atau "Simpan Perubahan" terlebih dahulu.');
    }
    const guru = document.getElementById('jGuru').value;
    const mapel = document.getElementById('jMapel').value;
    const kelas = document.getElementById('jKelas').value;
    const ruang = document.getElementById('jRuang').value;
    const hari = document.getElementById('jHari').value;
    const jamMulai = parseInt(document.getElementById('jJamMulai').value);
    const jumlahJam = parseInt(document.getElementById('jJmlJam').value);
    const status = document.getElementById('inputStatus');

    if (!guru || !mapel || !kelas || !ruang) { status.innerHTML = '<div class="alert alert-danger">⚠️ Lengkapi semua field!</div>'; return; }
    if (hari === 'Jumat') { status.innerHTML = '<div class="alert alert-danger">🚫 <strong>HARI LIBUR!</strong> Jumat tidak dapat dijadwalkan.</div>'; return; }

    const jamAkhir = jamMulai + jumlahJam - 1;
    if (jamAkhir > 8) { status.innerHTML = `<div class="alert alert-danger">🚫 Blok jam melewati Jam 8!</div>`; return; }

    const jams = [];
    for (let i = 0; i < jumlahJam; i++) jams.push(String(jamMulai + i));

    for (let jam of jams) {
        if (data.jadwal.find(j => j.guru === guru && j.hari === hari && j.jam === jam)) {
            const g = data.guru.find(x => x.nip === guru);
            status.innerHTML = `<div class="alert alert-danger">🚫 <strong>BENTROK GURU!</strong> ${g.nama} sudah mengajar ${hari} jam ${jam}.</div>`; return;
        }
        if (data.jadwal.find(j => j.kelas === kelas && j.hari === hari && j.jam === jam)) {
            status.innerHTML = `<div class="alert alert-danger">🚫 <strong>BENTROK KELAS!</strong> ${kelas} sudah ada jadwal ${hari} jam ${jam}.</div>`; return;
        }
        if (data.jadwal.find(j => j.ruang === ruang && j.hari === hari && j.jam === jam)) {
            status.innerHTML = `<div class="alert alert-danger">🚫 <strong>BENTROK RUANGAN!</strong></div>`; return;
        }
    }

    const baseId = Date.now();
    for (let i = 0; i < jams.length; i++) {
        data.jadwal.push({ guru, mapel, kelas, ruang, hari, jam: jams[i], id: baseId + i });
    }
    save(); renderJadwal();
    status.innerHTML = `<div class="alert alert-success">✅ Jadwal ${jumlahJam} jam tersimpan & auto-sync ke Sheets!</div>`;
    resetFormJadwal();
}

function resetFormJadwal() {
    ['jGuru','jMapel','jKelas','jRuang','jTingkatan'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    const hariEl = document.getElementById('jHari'); if (hariEl) hariEl.value = 'Senin';
    const jamMulaiEl = document.getElementById('jJamMulai'); if (jamMulaiEl) jamMulaiEl.value = '1';
    const jmlJamEl = document.getElementById('jJmlJam'); if (jmlJamEl) jmlJamEl.value = '1';
    const statusEl = document.getElementById('inputStatus'); if (statusEl) statusEl.innerHTML = '';
    updateJamPreview();
    
    // Jika sedang edit mode, jangan reset judul/tombol
    if (editMode) return;
    
    const titleEl = document.getElementById('formJadwalTitle');
    if (titleEl) titleEl.innerText = '✏️ Input Jadwal Pembelajaran';
    
    const btnSimpan = document.getElementById('btnSimpanJadwal');
    if (btnSimpan) {
        btnSimpan.innerText = '💾 Simpan Jadwal';
        btnSimpan.className = 'btn btn-primary';
        btnSimpan.setAttribute('onclick', 'tambahJadwal()');
    }
    
    const btnBatal = document.getElementById('btnBatalJadwal');
    if (btnBatal) btnBatal.style.display = 'none';
}

function updateJamPreview() {
    const jamMulai = parseInt(document.getElementById('jJamMulai').value);
    const jumlahJam = parseInt(document.getElementById('jJmlJam').value);
    const hari = document.getElementById('jHari').value;
    const box = document.getElementById('jamPreview');
    const jamAkhir = jamMulai + jumlahJam - 1;
    if (jamAkhir > 8) { box.className = 'jam-preview error'; box.innerHTML = '⚠️ Tidak valid!'; return; }
    box.className = 'jam-preview';
    let html = `<strong style="color:#1e3c72;">${hari}:</strong>&nbsp;`;
    for (let i = 0; i < jumlahJam; i++) {
        const j = jamMulai + i;
        if (i > 0) html += `<span class="chip chip-arrow">→</span>`;
        html += `<span class="chip">Jam ${j}</span><span class="chip chip-waktu">${waktuMap[j]}</span>`;
    }
    box.innerHTML = html;
}

// ========== FUNGSI BARU: Build Edit Groups ==========
function buildEditGroups() {
    const sorted = [...data.jadwal].sort((a,b) => 
        hariList.indexOf(a.hari) - hariList.indexOf(b.hari) || 
        parseInt(a.jam) - parseInt(b.jam)
    );
    
    currentEditGroups = {};
    sorted.forEach(j => {
        const key = `${j.guru}|${j.kelas}|${j.mapel}|${j.ruang}|${j.hari}`;
        if (!currentEditGroups[key]) {
            currentEditGroups[key] = { 
                ids: [j.id], 
                jamMulai: parseInt(j.jam), 
                jumlah: 1, 
                data: j 
            };
        } else {
            const b = currentEditGroups[key];
            if (parseInt(j.jam) === b.jamMulai + b.jumlah) {
                b.ids.push(j.id);
                b.jumlah++;
            } else {
                const newKey = key + `#${j.jam}`;
                currentEditGroups[newKey] = { 
                    ids: [j.id], 
                    jamMulai: parseInt(j.jam), 
                    jumlah: 1, 
                    data: j 
                };
            }
        }
    });
    return currentEditGroups;
}

// ========== FUNGSI BARU: Edit Jadwal ==========
function editJadwal(groupId) {
    const groups = buildEditGroups();
    const keys = Object.keys(groups);
    const idx = parseInt(groupId.replace('grp_',''));
    const targetGroup = groups[keys[idx]];
    
    if (!targetGroup) { alert('Jadwal tidak ditemukan!'); return; }
    
    const jadwal = targetGroup.data;
    
    // Isi form dengan data
    const tingkatan = getTingkatanKelas(jadwal.kelas);
    document.getElementById('jTingkatan').value = tingkatan;
    filterInputByTingkatan();
    
    document.getElementById('jGuru').value = jadwal.guru;
    document.getElementById('jMapel').value = jadwal.mapel;
    document.getElementById('jKelas').value = jadwal.kelas;
    document.getElementById('jRuang').value = jadwal.ruang;
    document.getElementById('jHari').value = jadwal.hari;
    document.getElementById('jJamMulai').value = String(targetGroup.jamMulai);
    document.getElementById('jJmlJam').value = String(targetGroup.jumlah);
    
    updateJamPreview();
    
    // Aktifkan mode edit
    editMode = true;
    editGroupIds = targetGroup.ids;
    
    // Ubah UI form
    const titleEl = document.getElementById('formJadwalTitle');
    if (titleEl) titleEl.innerText = `✏️ Edit Jadwal (${targetGroup.jumlah} jam)`;
    
    const btnSimpan = document.getElementById('btnSimpanJadwal');
    if (btnSimpan) {
        btnSimpan.innerText = '💾 Simpan Perubahan';
        btnSimpan.className = 'btn btn-warning';
        btnSimpan.setAttribute('onclick', 'updateJadwal()');
    }
    
    // Tampilkan tombol batal
    let btnBatal = document.getElementById('btnBatalJadwal');
    if (!btnBatal) {
        btnBatal = document.createElement('button');
        btnBatal.id = 'btnBatalJadwal';
        btnBatal.className = 'btn btn-outline';
        btnBatal.innerText = '❌ Batal Edit';
        btnBatal.onclick = batalEditJadwal;
        btnBatal.style.marginRight = '5px';
        btnBatal.style.marginBottom = '5px';
        btnSimpan.parentNode.insertBefore(btnBatal, btnSimpan.nextSibling);
    }
    btnBatal.style.display = 'inline-block';
    
    // Tampilkan status edit
    const status = document.getElementById('inputStatus');
    if (status) {
        status.innerHTML = `<div class="alert alert-info">✏️ <strong>Mode Edit:</strong> Mengubah jadwal ${targetGroup.jumlah} jam (${jadwal.hari} Jam ${targetGroup.jamMulai}-${targetGroup.jamMulai + targetGroup.jumlah - 1}). Ubah data lalu klik "Simpan Perubahan".</div>`;
    }
    
    // Scroll ke form
    document.getElementById('input').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ========== FUNGSI BARU: Update Jadwal ==========
function updateJadwal() {
    if (!editMode || editGroupIds.length === 0) {
        return alert('Tidak ada jadwal yang sedang diedit!');
    }
    
    const guru = document.getElementById('jGuru').value;
    const mapel = document.getElementById('jMapel').value;
    const kelas = document.getElementById('jKelas').value;
    const ruang = document.getElementById('jRuang').value;
    const hari = document.getElementById('jHari').value;
    const jamMulai = parseInt(document.getElementById('jJamMulai').value);
    const jumlahJam = parseInt(document.getElementById('jJmlJam').value);
    const status = document.getElementById('inputStatus');
    
    if (!guru || !mapel || !kelas || !ruang) {
        status.innerHTML = '<div class="alert alert-danger">⚠️ Lengkapi semua field!</div>';
        return;
    }
    
    if (hari === 'Jumat') {
        status.innerHTML = '<div class="alert alert-danger">🚫 <strong>HARI LIBUR!</strong> Jumat tidak dapat dijadwalkan.</div>';
        return;
    }
    
    const jamAkhir = jamMulai + jumlahJam - 1;
    if (jamAkhir > 8) {
        status.innerHTML = `<div class="alert alert-danger">🚫 Blok jam melewati Jam 8!</div>`;
        return;
    }
    
    const jams = [];
    for (let i = 0; i < jumlahJam; i++) jams.push(String(jamMulai + i));
    
    // Cek bentrok dengan jadwal LAIN (exclude yang sedang diedit)
    for (let jam of jams) {
        if (data.jadwal.find(j => j.guru === guru && j.hari === hari && j.jam === jam && !editGroupIds.includes(j.id))) {
            const g = data.guru.find(x => x.nip === guru);
            status.innerHTML = `<div class="alert alert-danger">🚫 <strong>BENTROK GURU!</strong> ${g.nama} sudah mengajar ${hari} jam ${jam}.</div>`;
            return;
        }
        if (data.jadwal.find(j => j.kelas === kelas && j.hari === hari && j.jam === jam && !editGroupIds.includes(j.id))) {
            status.innerHTML = `<div class="alert alert-danger">🚫 <strong>BENTROK KELAS!</strong> ${kelas} sudah ada jadwal ${hari} jam ${jam}.</div>`;
            return;
        }
        if (data.jadwal.find(j => j.ruang === ruang && j.hari === hari && j.jam === jam && !editGroupIds.includes(j.id))) {
            status.innerHTML = `<div class="alert alert-danger">🚫 <strong>BENTROK RUANGAN!</strong></div>`;
            return;
        }
    }
    
    // Hapus jadwal lama (semua ID dalam grup)
    data.jadwal = data.jadwal.filter(j => !editGroupIds.includes(j.id));
    
    // Tambah jadwal baru
    const baseId = Date.now();
    for (let i = 0; i < jams.length; i++) {
        data.jadwal.push({ guru, mapel, kelas, ruang, hari, jam: jams[i], id: baseId + i });
    }
    
    save();
    renderJadwal();
    status.innerHTML = `<div class="alert alert-success">✅ Jadwal berhasil diperbarui! (${jumlahJam} jam, ${hari} Jam ${jams[0]}-${jams[jams.length-1]})</div>`;
    
    batalEditJadwal();
}

// ========== FUNGSI BARU: Batal Edit ==========
function batalEditJadwal() {
    editMode = false;
    editGroupIds = [];
    
    const titleEl = document.getElementById('formJadwalTitle');
    if (titleEl) titleEl.innerText = '✏️ Input Jadwal Pembelajaran';
    
    const btnSimpan = document.getElementById('btnSimpanJadwal');
    if (btnSimpan) {
        btnSimpan.innerText = '💾 Simpan Jadwal';
        btnSimpan.className = 'btn btn-primary';
        btnSimpan.setAttribute('onclick', 'tambahJadwal()');
    }
    
    const btnBatal = document.getElementById('btnBatalJadwal');
    if (btnBatal) btnBatal.style.display = 'none';
    
    const status = document.getElementById('inputStatus');
    if (status) status.innerHTML = '';
    
    resetFormJadwal();
}

// ========== FUNGSI BARU: Render Jadwal dengan Tombol Edit ==========
function renderJadwal() {
    const groups = buildEditGroups();
    const keys = Object.keys(groups);
    
    // Bangun map: id -> index grup
    const idToGroupIdx = {};
    keys.forEach((key, idx) => {
        groups[key].ids.forEach(id => {
            idToGroupIdx[String(id)] = idx;
        });
    });
    
    const sorted = [...data.jadwal].sort((a,b) => 
        hariList.indexOf(a.hari) - hariList.indexOf(b.hari) || 
        parseInt(a.jam) - parseInt(b.jam)
    );
    
    document.getElementById('tblJadwal').innerHTML = sorted.map(j => {
        const g = data.guru.find(x => x.nip === j.guru);
        const m = data.mapel.find(x => x.kode === j.mapel);
        const tingkatan = getTingkatanKelas(j.kelas);
        const grpIdx = idToGroupIdx[String(j.id)];
        const grp = grpIdx !== undefined ? groups[keys[grpIdx]] : null;
        const isBlokAwal = grp && grp.ids[0] === j.id;
        const jumlahJam = grp ? grp.jumlah : 1;
        
        const btnEdit = isBlokAwal 
            ? `<button class="btn btn-warning btn-sm" onclick="editJadwal('grp_${grpIdx}')" style="margin-right:5px;">✏️ Edit</button>` 
            : `<span style="color:#999; font-size:11px;">↳ bagian blok</span>`;
        
        return `<tr>
            <td><strong>${j.hari}</strong></td>
            <td>${j.jam} (${waktuMap[j.jam]})</td>
            <td><span class="badge badge-tingkatan">${tingkatan}</span></td>
            <td>${j.kelas}</td>
            <td><span class="badge" style="background:${m?m.warna:'#ccc'}">${m?m.nama:j.mapel}</span></td>
            <td>${g?g.nama:'-'}</td>
            <td>${j.ruang}</td>
            <td><span class="badge badge-success">✓ Valid${jumlahJam > 1 ? ' (' + jumlahJam + ' jam)' : ''}</span></td>
            <td>
                ${btnEdit}
                <button class="btn btn-danger btn-sm" onclick="hapusJadwal(${j.id})">Hapus</button>
            </td>
        </tr>`;
    }).join('') || '<tr><td colspan="9" style="text-align:center;color:#999;">Belum ada jadwal</td></tr>';
}

function hapusJadwal(id) { 
    if(confirm('Hapus jadwal ini?')) {
        data.jadwal = data.jadwal.filter(j => j.id !== id); 
        save(); 
        renderJadwal();
    }
}

// ========== VIEW ==========
function initView() {
    const mode = document.getElementById('viewMode').value, sel = document.getElementById('viewSelect');
    if (mode === 'kelas') sel.innerHTML = '<option value="">-- Pilih Kelas --</option>' + data.kelas.map(k => `<option value="${k.nama}">${k.nama} (${k.tingkatan})</option>`).join('');
    if (mode === 'guru') sel.innerHTML = '<option value="">-- Pilih Guru --</option>' + data.guru.map(g => `<option value="${g.nip}">${g.nama}</option>`).join('');
    if (mode === 'ruang') sel.innerHTML = '<option value="">-- Pilih Ruangan --</option>' + data.ruang.map(r => `<option value="${r.kode}">${r.nama}</option>`).join('');
    renderView();
}
function renderView() {
    const mode = document.getElementById('viewMode').value, val = document.getElementById('viewSelect').value;
    if (!val) { document.getElementById('viewResult').innerHTML = ''; return; }
    let filtered = [], title = '';
    if (mode === 'kelas') { filtered = data.jadwal.filter(j => j.kelas === val); const k = data.kelas.find(x=>x.nama===val); title = `Jadwal Kelas: ${val} (${k?k.tingkatan:''})`; }
    if (mode === 'guru') { filtered = data.jadwal.filter(j => j.guru === val); const g = data.guru.find(x=>x.nip===val); title = `Jadwal Mengajar: ${g?g.nama:val}`; }
    if (mode === 'ruang') { filtered = data.jadwal.filter(j => j.ruang === val); title = `Jadwal Ruangan: ${val}`; }
    filtered.sort((a,b) => hariList.indexOf(a.hari)-hariList.indexOf(b.hari) || a.jam-b.jam);
    let html = `<h3 style="color:#1e3c72;">${title}</h3><table><thead><tr><th>Hari</th><th>Jam</th><th>Kelas</th><th>Mapel</th><th>Guru</th><th>Ruangan</th></tr></thead><tbody>`;
    if (filtered.length === 0) html += '<tr><td colspan="6" style="text-align:center;color:#999;">Tidak ada jadwal</td></tr>';
    filtered.forEach(j => { const g = data.guru.find(x => x.nip === j.guru), m = data.mapel.find(x => x.kode === j.mapel); html += `<tr><td><strong>${j.hari}</strong></td><td>${j.jam} (${waktuMap[j.jam]})</td><td>${j.kelas}</td><td><span class="badge" style="background:${m?m.warna:'#ccc'}">${m?m.nama:j.mapel}</span></td><td>${g?g.nama:'-'}</td><td>${j.ruang}</td></tr>`; });
    html += '</tbody></table>';
    document.getElementById('viewResult').innerHTML = html;
}

// ========== MATRIX ==========
function initMatrix() {
    const mode = document.getElementById('matrixMode').value, sel = document.getElementById('matrixSelect');
    if (mode === 'kelas') sel.innerHTML = '<option value="">-- Pilih Kelas --</option>' + data.kelas.map(k => `<option value="${k.nama}">${k.nama} (${k.tingkatan})</option>`).join('');
    else sel.innerHTML = '<option value="">-- Pilih Guru --</option>' + data.guru.map(g => `<option value="${g.nip}">${g.nama}</option>`).join('');
    renderMatrix();
}
function renderMatrix() {
    const mode = document.getElementById('matrixMode').value, val = document.getElementById('matrixSelect').value;
    if (!val) { document.getElementById('matrixResult').innerHTML = '<div class="alert alert-info">Silakan pilih.</div>'; return; }
    const jam = [1,2,3,4,5,6,7,8];
    let filtered = [], title = '';
    if (mode === 'kelas') { filtered = data.jadwal.filter(j => j.kelas === val); const k = data.kelas.find(x=>x.nama===val); title = `Matriks Jadwal Kelas: ${val}`; }
    else { filtered = data.jadwal.filter(j => j.guru === val); const guru = data.guru.find(g => g.nip === val); title = `Matriks Jadwal Mengajar: ${guru?guru.nama:val}`; }
    let html = `<h3 style="color:#1e3c72; margin-bottom:15px;">${title}</h3><table class="matrix-table" style="border-collapse:collapse; width:100%;"><thead><tr style="background:#1e3c72; color:white;"><th>Jam / Hari</th>`;
    hariList.forEach(h => html += `<th style="padding:10px; ${h==='Jumat'?'background:#9e9e9e;':''}">${h}${h==='Jumat'?'<br><small>(LIBUR)</small>':''}</th>`);
    html += '</tr></thead><tbody>';
    jam.forEach(j => {
        html += `<tr style="background:#f0f2f5;"><th style="padding:8px; text-align:left;">Jam ${j}<br><small>${waktuMap[j]}</small></th>`;
        hariList.forEach(h => {
            if (h === 'Jumat') { html += `<td class="matrix-libur">🚫</td>`; return; }
            const cell = filtered.find(x => x.hari === h && parseInt(x.jam) === j);
            if (cell) {
                const m = data.mapel.find(x => x.kode === cell.mapel), g = data.guru.find(x => x.nip === cell.guru);
                let label = mode === 'kelas' ? `<strong>${m?m.nama:cell.mapel}</strong><br><small style="color:#666;">${g?g.nama:''}</small>` : `<strong>${cell.kelas}</strong><br><small style="color:#666;">${m?m.nama:cell.mapel}</small>`;
                html += `<td style="padding:8px; background:${m?hexToRgba(m.warna,0.15):'#e3f2fd'}; color:${m?m.warna:'#1565c0'}; border:1px solid #ddd; vertical-align:top; font-size:11px;">${label}</td>`;
            } else html += '<td style="padding:8px; border:1px solid #ddd; text-align:center; color:#ccc;">-</td>';
        });
        html += '</tr>';
    });
    html += '</tbody></table>';
    document.getElementById('matrixResult').innerHTML = html;
}

// ========== CETAK ==========
function previewRoster() {
    const nip = document.getElementById('cetakGuruSelect').value;
    const btn = document.getElementById('btnDownloadGuru'), tabel = document.getElementById('tabelRosterCetak');
    if (!nip) { tabel.innerHTML = ''; btn.disabled = true; return; }
    const guru = data.guru.find(g => g.nip === nip);
    if (!guru) { alert('❌ Data guru tidak ditemukan!'); btn.disabled = true; return; }
    btn.disabled = false;
    document.getElementById('pdfJudul').innerText = `GURU PON-PES DDI MATTOANGING`;
    document.getElementById('pdfFooterText').innerText = `ROSTER GURU PON-PES DDI MATTOANGING TAHUN PELAJARAN 2026-2027`;
    document.getElementById('pdfTeacherLine').innerHTML = `Teacher: <span style="text-decoration: underline; font-weight: bold;">${guru.nama}</span>`;
    const now = new Date();
    document.getElementById('tglCetak').innerText = `${now.getMonth()+1}/${now.getDate()}/${now.getFullYear()}`;
    const jadwalGuru = data.jadwal.filter(j => j.guru === nip);
    const seen = new Set();
    const uniqueJadwal = jadwalGuru.filter(j => { const key = `${j.hari}-${j.jam}`; if (seen.has(key)) return false; seen.add(key); return true; }).sort((a,b) => hariList.indexOf(a.hari)-hariList.indexOf(b.hari) || a.jam-b.jam);
    let html = '<thead><tr><th class="hari-col">Hari</th>';
    for (let i = 1; i <= 8; i++) html += `<th class="jam-header">${i}<br>${waktuMap[i]}</th>`;
    html += '</tr></thead><tbody>';
    hariList.forEach(hari => {
        if (hari === 'Jumat') { html += `<tr class="hari-libur"><td class="hari-col">Jumat <span class="libur-label">(LIBUR)</span></td>`; for (let j = 1; j <= 8; j++) html += '<td></td>'; html += '</tr>'; return; }
        html += `<tr><td class="hari-col">${hari}</td>`;
        for (let j = 1; j <= 8; j++) {
            if (hari === 'Senin' && j === 1) { html += `<td class="filled" style="background:#fff8e1;"><div class="cell-mapel" style="color:#e65100;">🇮🇩 UPACARA</div><div class="cell-kelas">BENDERA</div></td>`; continue; }
            const cell = uniqueJadwal.find(x => x.hari === hari && parseInt(x.jam) === j);
            if (cell) {
                const m = data.mapel.find(x => x.kode === cell.mapel);
                const k = data.kelas.find(x => x.nama === cell.kelas);
                const bg = m ? hexToRgba(m.warna, 0.18) : 'rgba(33,150,243,0.15)';
                const fg = m ? m.warna : '#1565c0';
                html += `<td class="filled" style="background:${bg};"><div class="cell-mapel" style="color:${fg};">${m?m.nama:cell.mapel}</div><div class="cell-kelas">${k?k.nama:cell.kelas}</div></td>`;
            } else html += '<td></td>';
        }
        html += '</tr>';
    });
    html += '</tbody>';
    tabel.innerHTML = html;
}

function previewRosterKelas() {
    const namaKelas = document.getElementById('cetakKelasSelect').value;
    const btn = document.getElementById('btnDownloadKelas'), tabel = document.getElementById('tabelRosterCetak');
    if (!namaKelas) { tabel.innerHTML = ''; btn.disabled = true; return; }
    const kelas = data.kelas.find(k => k.nama === namaKelas);
    if (!kelas) { alert('❌ Data kelas tidak ditemukan!'); btn.disabled = true; return; }
    btn.disabled = false;
    const tingkatan = kelas.tingkatan || '';
    document.getElementById('pdfJudul').innerText = `JADWAL KELAS ${namaKelas} (${tingkatan}) PON-PES DDI MATTOANGING`;
    document.getElementById('pdfFooterText').innerText = `JADWAL KELAS ${namaKelas} (${tingkatan}) PON-PES DDI MATTOANGING TAHUN PELAJARAN 2026-2027`;
    const waliNama = kelas.wali ? (data.guru.find(g => g.nip === kelas.wali)?.nama || '-') : '-';
    document.getElementById('pdfTeacherLine').innerHTML = `Wali Kelas: <span style="text-decoration: underline; font-weight: bold;">${waliNama}</span>`;
    const now = new Date();
    document.getElementById('tglCetak').innerText = `${now.getMonth()+1}/${now.getDate()}/${now.getFullYear()}`;
    const jadwalKelas = data.jadwal.filter(j => j.kelas === namaKelas);
    const seen = new Set();
    const uniqueJadwal = jadwalKelas.filter(j => { const key = `${j.hari}-${j.jam}`; if (seen.has(key)) return false; seen.add(key); return true; }).sort((a,b) => hariList.indexOf(a.hari)-hariList.indexOf(b.hari) || a.jam-b.jam);
    let html = '<thead><tr><th class="hari-col">Hari</th>';
    for (let i = 1; i <= 8; i++) html += `<th class="jam-header">${i}<br>${waktuMap[i]}</th>`;
    html += '</tr></thead><tbody>';
    hariList.forEach(hari => {
        if (hari === 'Jumat') { html += `<tr class="hari-libur"><td class="hari-col">Jumat <span class="libur-label">(LIBUR)</span></td>`; for (let j = 1; j <= 8; j++) html += '<td></td>'; html += '</tr>'; return; }
        html += `<tr><td class="hari-col">${hari}</td>`;
        for (let j = 1; j <= 8; j++) {
            if (hari === 'Senin' && j === 1) { html += `<td class="filled" style="background:#fff8e1;"><div class="cell-mapel" style="color:#e65100;">🇮🇩 UPACARA</div><div class="cell-guru">BENDERA</div></td>`; continue; }
            const cell = uniqueJadwal.find(x => x.hari === hari && parseInt(x.jam) === j);
            if (cell) {
                const m = data.mapel.find(x => x.kode === cell.mapel);
                const g = data.guru.find(x => x.nip === cell.guru);
                const bg = m ? hexToRgba(m.warna, 0.18) : 'rgba(33,150,243,0.15)';
                const fg = m ? m.warna : '#1565c0';
                html += `<td class="filled" style="background:${bg};"><div class="cell-mapel" style="color:${fg};">${m?m.nama:cell.mapel}</div><div class="cell-guru">${g?g.nama:'-'}</div></td>`;
            } else html += '<td></td>';
        }
        html += '</tr>';
    });
    html += '</tbody>';
    tabel.innerHTML = html;
}

function downloadPDF(mode) {
    const tabel = document.getElementById('tabelRosterCetak');
    if (!tabel || tabel.rows.length <= 1) { alert('⚠️ Tabel jadwal masih kosong!'); return; }
    const element = document.getElementById('areaCetakPDF');
    element.style.display = 'block';
    let filename = '';
    if (mode === 'guru') {
        const guru = data.guru.find(g => g.nip === document.getElementById('cetakGuruSelect').value);
        if (!guru) { alert('❌ Data guru tidak ditemukan!'); element.style.display = 'none'; return; }
        filename = `Roster_Guru_${guru.nama.replace(/\s+/g,'_')}.pdf`;
    } else {
        const kelas = data.kelas.find(k => k.nama === document.getElementById('cetakKelasSelect').value);
        if (!kelas) { alert('❌ Data kelas tidak ditemukan!'); element.style.display = 'none'; return; }
        filename = `Jadwal_Kelas_${kelas.nama.replace(/\s+/g,'_')}_${kelas.tingkatan}.pdf`;
    }
    const opt = { margin: 10, filename, image: { type: 'jpeg', quality: 0.98 }, html2canvas: { scale: 2, useCORS: true, allowTaint: true, backgroundColor: '#ffffff', logging: false }, jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' } };
    const btnId = mode === 'guru' ? 'btnDownloadGuru' : 'btnDownloadKelas';
    const btn = document.getElementById(btnId);
    const originalText = btn.innerText;
    btn.innerText = '⏳ Memproses PDF...'; btn.disabled = true;
    html2pdf().set(opt).from(element).save().then(() => { element.style.display = 'none'; btn.innerText = originalText; btn.disabled = false; }).catch((err) => { alert('❌ Gagal membuat PDF.'); element.style.display = 'none'; btn.innerText = originalText; btn.disabled = false; });
}

// ========== UTILS ==========
function updateStats() {
    document.getElementById('statGuru').innerText = data.guru.length;
    document.getElementById('statKelas').innerText = data.kelas.length;
    document.getElementById('statJadwal').innerText = data.jadwal.length;
    let bentrok = 0;
    data.jadwal.forEach((j,i) => { data.jadwal.forEach((k,idx) => { if (i!==idx && j.hari===k.hari && j.jam===k.jam) { if (j.guru===k.guru||j.kelas===k.kelas||j.ruang===k.ruang) bentrok++; } }); });
    document.getElementById('statBentrok').innerText = bentrok/2;
}
function exportData() {
    const blob = new Blob([JSON.stringify(data, null, 2)], {type:'application/json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `sijab-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
}
function importData(e) {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => { try { if (confirm('Import akan menimpa data. Lanjutkan?')) { data = JSON.parse(ev.target.result); save(); renderAll(); alert('✅ Data berhasil diimport!'); } } catch(err) { alert('❌ File tidak valid!'); } };
    reader.readAsText(file);
}
function resetAll() {
    if (confirm('⚠️ Semua data akan dihapus! Lanjutkan?') && confirm('Yakin?')) {
        data = {guru:[], kelas:[], mapel:[], ruang:[], jadwal:[]};
        save(); renderAll(); alert('✅ Data direset.');
    }
}
function renderAll() {
    renderGuru(); renderKelas(); renderMapel(); renderRuang(); renderJadwal();
    refreshDropdowns(); updateStats(); applyLogo();
}

// ========== INIT ==========
const hari = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
const bulan = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const now = new Date();
document.getElementById('currentDate').innerText = `${hari[now.getDay()]}, ${now.getDate()} ${bulan[now.getMonth()]} ${now.getFullYear()}`;

renderAll();
updateJamPreview();
