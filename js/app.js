/* Standalone Runtime Shim (molekul-studyosu) — zero-backend, zero-login, localStorage-only via VibeRuntime */
window.__VIBE_STANDALONE__ = true;
window.__VIBE_APP_ID__ = "molekul-studyosu";
if (typeof window.isLoggedIn !== 'function') window.isLoggedIn = function () { return false; };
if (typeof window.getCurrentUser !== 'function') window.getCurrentUser = function () { return null; };
if (typeof window.syncAppUserData !== 'function') window.syncAppUserData = async function () { return null; };
if (typeof window.saveAppUserData !== 'function') window.saveAppUserData = async function (aid, k, v) {
  return window.VibeRuntime ? window.VibeRuntime.storage.set(aid, k, v) : false;
};

const STORAGE_KEY = 'vibe_molekul_lab';
function isMolekulStandalone() {
  if (typeof window !== 'undefined' && window.__VIBE_STANDALONE__ === true) return true;
  if (typeof window !== 'undefined' && window.VibeRuntime && window.VibeRuntime.isStandalone === true) return true;
  try {
    const h = (window.location && window.location.hostname) || '';
    const p = (window.location && window.location.protocol) || '';
    return p === 'file:' || h.endsWith('.github.io');
  } catch (_) { return false; }
}
// XSS Prevention: HTML escape utility
function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

        let glViewer = null;
        let activeModel = null;
        let currentSdfData = '';
        let currentStyle = 'ballAndStick';
        let isSpinning = true;
        let currentMolInfo = {
          name: 'Caffeine',
          trName: 'Kafein',
          formula: 'C8H10N4O2',
          weight: '194.19',
          iupac: '1,3,7-trimethylpurine-2,6-dione',
          cid: 2519
        };

        // 1. 3Dmol Sahnesini Başlat
        function init3DmolViewer() {
          const container = document.getElementById('g3d-viewport');
          if (!container || typeof $3Dmol === 'undefined') return;

          container.replaceChildren();
          const config = { backgroundColor: '#ffffff' };
          glViewer = $3Dmol.createViewer(container, config);
        }

        // 2. Molekül Verisi Çek ve Yükle
        async function loadMolecule(name, trName = '') {
          showLoading(true, `"${name}" 3D koordinatları PubChem'den çekiliyor...`);

          try {
            let data;
            if (isMolekulStandalone()) {
              const cleanName = String(name || 'caffeine').replace(/[^a-zA-Z0-9\s\-_,()]/g, '').slice(0, 50).trim();
              const enc = encodeURIComponent(cleanName);
              const [propRes, sdfRes] = await Promise.all([
                fetch(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${enc}/property/MolecularFormula,MolecularWeight,IUPACName,CanonicalSMILES/JSON`),
                fetch(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${enc}/SDF?record_type=3d`)
              ]);
              if (!propRes.ok || !sdfRes.ok) throw new Error('Molekül 3D verisi PubChem arşivinde bulunamadı');
              const propData = await propRes.json();
              const sdfText = await sdfRes.text();
              const p = (propData.PropertyTable && propData.PropertyTable.Properties && propData.PropertyTable.Properties[0]) || {};
              data = { success: true, name: cleanName, cid: p.CID || null, formula: p.MolecularFormula || '', weight: p.MolecularWeight || '', iupac: p.IUPACName || cleanName, smiles: p.CanonicalSMILES || p.ConnectivitySMILES || '', sdf: sdfText };
            } else {
              const res = await fetch(`/api/molekul/data?name=${encodeURIComponent(name)}`);
              data = await res.json();
            }

            if (!data.success || !data.sdf) {
              throw new Error(data.error || 'Molekül bulunamadı');
            }

            currentSdfData = data.sdf;
            currentMolInfo = {
              name: data.name,
              trName: trName || data.name,
              formula: data.formula || 'Bileşik',
              weight: data.weight ? data.weight + ' g/mol' : '-',
              iupac: data.iupac || data.name,
              cid: data.cid || '-'
            };

            updateInfoCard();
            renderModelInViewer(data.sdf);
            updateSaveButtonState();
          } catch(err) {
            showToast('Molekül yüklenemedi: ' + err.message);
          } finally {
            showLoading(false);
          }
        }

        function renderModelInViewer(sdf) {
          if (!glViewer) init3DmolViewer();
          if (!glViewer) return;

          glViewer.clear();
          activeModel = glViewer.addModel(sdf, 'sdf');
          applyCurrentStyle();
          glViewer.zoomTo();
          glViewer.render();

          if (isSpinning) {
            glViewer.spin('y', 1.0);
          }
        }

        function applyCurrentStyle() {
          if (!glViewer || !activeModel) return;

          activeModel.setStyle({}, {}); // Temizle

          if (currentStyle === 'ballAndStick') {
            activeModel.setStyle({}, {
              stick: { radius: 0.16, colorscheme: 'Jmol' },
              sphere: { scale: 0.32, colorscheme: 'Jmol' }
            });
          } else if (currentStyle === 'sphere') {
            activeModel.setStyle({}, {
              sphere: { scale: 0.85, colorscheme: 'Jmol' }
            });
          } else if (currentStyle === 'stick') {
            activeModel.setStyle({}, {
              stick: { radius: 0.28, colorscheme: 'Jmol' }
            });
          } else if (currentStyle === 'wireframe') {
            activeModel.setStyle({}, {
              line: { linewidth: 2.5, colorscheme: 'Jmol' }
            });
          }

          glViewer.render();
        }

        function setRenderStyle(style) {
          currentStyle = style;
          ['ballAndStick', 'sphere', 'stick', 'wireframe'].forEach(s => {
            const btn = document.getElementById('btn-st-' + s);
            if (s === style) {
              btn.className = 'style-btn px-3 py-1 rounded-lg font-bold bg-teal-500 text-slate-950 transition shadow';
            } else {
              btn.className = 'style-btn px-3 py-1 rounded-lg font-bold text-mistral-slate hover:text-white transition';
            }
          });
          applyCurrentStyle();
        }

        function toggleSpin() {
          if (!glViewer) return;
          isSpinning = !isSpinning;
          const label = document.getElementById('label-spin');

          if (isSpinning) {
            glViewer.spin('y', 1.0);
            label.innerText = 'Döndür: Açık';
          } else {
            glViewer.spin(false);
            label.innerText = 'Döndür: Kapalı';
          }
        }

        function resetCamera() {
          if (!glViewer) return;
          glViewer.zoomTo();
          glViewer.render();
        }

        // 3. Bilgi Kartlarını Güncelle
        function updateInfoCard() {
          document.getElementById('mol-display-name').innerText = currentMolInfo.trName || currentMolInfo.name;
          document.getElementById('mol-display-iupac').innerText = currentMolInfo.iupac;
          document.getElementById('mol-badge-formula').innerText = currentMolInfo.formula;
          document.getElementById('mol-badge-weight').innerText = currentMolInfo.weight;
          document.getElementById('stat-formula').innerText = currentMolInfo.formula;
          document.getElementById('stat-weight').innerText = currentMolInfo.weight;
          document.getElementById('stat-cid').innerText = currentMolInfo.cid;

          // Atom sayısını SDF'den kabaca hesapla
          const lines = currentSdfData.split(/\r?\n/);
          let atomCount = 0;
          if (lines.length > 3) {
            const countsLine = lines[3].trim().split(/\s+/);
            atomCount = parseInt(countsLine[0], 10) || 0;
          }
          document.getElementById('stat-atoms').innerText = atomCount > 0 ? (atomCount + ' Atom') : '3D Koordinat';
        }

        function loadPresetMolecule(engName, trName, formula) {
          document.getElementById('input-mol-search').value = engName;
          loadMolecule(engName, trName);
        }

        function searchMolecule() {
          const q = document.getElementById('input-mol-search').value.trim();
          if (!q) return;
          loadMolecule(q, q);
        }

        function showLoading(show, msg = '') {
          const box = document.getElementById('mol-loading');
          const txt = document.getElementById('mol-loading-msg');
          if (show) {
            box.classList.remove('hidden');
            if (msg) txt.innerText = msg;
          } else {
            box.classList.add('hidden');
          }
        }

        // 4. Kişisel Laboratuvarım (LocalStorage & SSO)
        function getSavedMolecules() {
          try {
            const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
            return Array.isArray(raw) ? raw.filter(m => m && (m.name || m.trName)) : [];
          } catch(e) {
            return [];
          }
        }

        function toggleSaveMolecule() {
          if (!currentMolInfo || (!currentMolInfo.name && !currentMolInfo.trName)) return;
          const cName = String(currentMolInfo.name || currentMolInfo.trName).toLowerCase();
          let list = getSavedMolecules();
          const exists = list.some(m => m && String(m.name || m.trName || '').toLowerCase() === cName);

          if (exists) {
            list = list.filter(m => m && String(m.name || m.trName || '').toLowerCase() !== cName);
            showToast('Molekül laboratuvardan çıkarıldı.');
          } else {
            list.unshift({
              name: currentMolInfo.name || currentMolInfo.trName,
              trName: currentMolInfo.trName || currentMolInfo.name,
              formula: currentMolInfo.formula || '',
              cid: currentMolInfo.cid || '',
              date: new Date().toLocaleDateString('tr-TR')
            });
            showToast(`"${currentMolInfo.trName || currentMolInfo.name}" laboratuvarınıza kaydedildi!`);
          }

          localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
          updateSaveButtonState();
          renderShelf();
        }

        function updateSaveButtonState() {
          const list = getSavedMolecules();
          const cName = (currentMolInfo && (currentMolInfo.name || currentMolInfo.trName)) ? String(currentMolInfo.name || currentMolInfo.trName).toLowerCase() : '';
          const exists = cName ? list.some(m => m && String(m.name || m.trName || '').toLowerCase() === cName) : false;
          const star = document.getElementById('star-icon');
          const label = document.getElementById('label-save-mol');

          if (star && label) {
            if (exists) {
              star.innerText = '★';
              label.innerText = 'Laboratuvarınızda Kayıtlı';
            } else {
              star.innerText = '☆';
              label.innerText = 'Laboratuvarıma Kaydet';
            }
          }
        }

        function renderShelf() {
          const grid = document.getElementById('mol-shelf-grid');
          const empty = document.getElementById('mol-shelf-empty');
          const list = getSavedMolecules();

          if (list.length === 0) {
            grid.replaceChildren();
            empty.classList.remove('hidden');
            return;
          }

          empty.classList.add('hidden');
          window.vibeSetHTML(grid, list.map(m => {
            const mName = String(m.name || m.trName || '').replace(/'/g, "\\\\'");
            const mTr = String(m.trName || m.name || '').replace(/'/g, "\\\\'");
            return `
              <div class="p-3 rounded-xl bg-white border border-mistral-hairline hover:border-mistral-orange/40 transition cursor-pointer flex flex-col justify-between" data-vibe-onclick="loadMolecule|${window.vibeEncodeToken(mName)}|${window.vibeEncodeToken(mTr)}">
                <div>
                  <span class="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-mistral-cream text-mistral-ink border border-mistral-beige-deep">${escapeHtml(m.formula || '3D')}</span>
                  <h4 class="font-bold text-xs text-mistral-ink truncate mt-2 hover:text-mistral-orange">${escapeHtml(m.trName || m.name)}</h4>
                  <p class="text-[10px] text-mistral-slate font-mono mt-0.5">CID: ${escapeHtml(m.cid || '-')}</p>
                </div>
                <div class="pt-2 border-t border-mistral-hairline-soft flex items-center justify-between mt-2.5 text-xs">
                  <span class="text-mistral-orange font-bold text-[10px]">3D Aç &rarr;</span>
                  <button data-vibe-onclick="stopprop|removeMolecule|${window.vibeEncodeToken(mName)}" class="text-mistral-slate hover:text-rose-500 text-xs"><svg class="w-3.5 h-3.5 inline-block shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
                </div>
              </div>
            `;
          }).join(''));
        }

        function removeMolecule(name) {
          if (!name) return;
          const target = String(name).toLowerCase();
          let list = getSavedMolecules();
          list = list.filter(m => m && String(m.name || m.trName || '').toLowerCase() !== target);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
          updateSaveButtonState();
          renderShelf();
        }

        async function clearSavedMolecules() {
          if (!(await window.VibeRuntime.confirm('Laboratuvarınızdaki tüm kayıtları silmek istediğinize emin misiniz?', { title: 'Kayıtları Temizle', confirmLabel: 'Tümünü Sil' }))) return;
          localStorage.removeItem(STORAGE_KEY);
          updateSaveButtonState();
          renderShelf();
        }

        function showToast(msg) {
          const toast = document.getElementById('mol-toast');
          toast.innerText = msg;
          toast.classList.remove('hidden');
          setTimeout(() => toast.classList.add('hidden'), 3500);
        }

        document.addEventListener('DOMContentLoaded', () => {
          init3DmolViewer();
          loadMolecule('caffeine', 'Kafein');
          renderShelf();
        });
window.loadMolecule = loadMolecule;
