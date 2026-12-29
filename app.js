
const PRODUCT_KEY = "reyonProducts";
const CATEGORY_KEY = "reyonCategories";

let products = JSON.parse(localStorage.getItem(PRODUCT_KEY) || "[]");
let categories = JSON.parse(localStorage.getItem(CATEGORY_KEY) || '["Genel"]');

let editingId = null;
let serviceWorkerRegistration = null;

const $ = id => document.getElementById(id);

// Verileri kaydet
function saveData() {
    localStorage.setItem(PRODUCT_KEY, JSON.stringify(products));
    localStorage.setItem(CATEGORY_KEY, JSON.stringify(categories));
}

// HTML güvenliği
function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

// Tarihi saat farklarından etkilenmeden hesapla
function dateValue(date) {
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return null;
    }

    const [year, month, day] = date.split("-").map(Number);
    const value = new Date(Date.UTC(year, month - 1, day));

    if (
        value.getUTCFullYear() !== year ||
        value.getUTCMonth() !== month - 1 ||
        value.getUTCDate() !== day
    ) {
        return null;
    }

    return value;
}

function dayDifference(date) {
    const target = dateValue(date);

    if (!target) return null;

    const today = new Date();
    const todayUTC = Date.UTC(
        today.getFullYear(),
        today.getMonth(),
        today.getDate()
    );

    return Math.round((target.getTime() - todayUTC) / 86400000);
}

// Tarihi GG.AA.YYYY biçiminde göster
function formatDate(date) {
    if (!dateValue(date)) return "-";

    const [year, month, day] = date.split("-");
    return `${day}.${month}.${year}`;
}

// Reyonları ekrana getir
function updateCategories() {
    const selectedCategory = $("filterCategory").value;

    $("category").innerHTML = "";
    $("filterCategory").innerHTML =
        '<option value="">Bütün reyonlar</option>';

    categories.forEach(category => {
        $("category").add(new Option(category, category));
        $("filterCategory").add(new Option(category, category));
    });

    if (categories.includes(selectedCategory)) {
        $("filterCategory").value = selectedCategory;
    }

    $("categoryList").innerHTML = categories.map(category => `
        <div class="category-item">
            ${escapeHTML(category)}
            ${category !== "Genel" ? `
                <button type="button"
                    data-action="delete-category"
                    data-category="${escapeHTML(category)}"
                    aria-label="${escapeHTML(category)} reyonunu sil">
                    ×
                </button>
            ` : ""}
        </div>
    `).join("");
}

// Yeni reyon ekle
function addCategory() {
    const name = $("newCategory").value.trim();

    if (!name) {
        alert("Reyon adı girin.");
        return;
    }

    if (categories.some(item => item.toLocaleLowerCase("tr-TR") === name.toLocaleLowerCase("tr-TR"))) {
        alert("Bu reyon zaten mevcut.");
        return;
    }

    categories.push(name);
    $("newCategory").value = "";

    saveData();
    updateCategories();
}

// Reyon sil
function deleteCategory(name) {
    if (products.some(product => product.category === name)) {
        alert("Bu reyonda ürünler var. Önce ürünleri başka reyona taşıyın.");
        return;
    }

    if (confirm(name + " reyonu silinsin mi?")) {
        categories = categories.filter(item => item !== name);
        saveData();
        updateCategories();
    }
}

// Yeni ürün kimliği oluştur
function createProductId() {
    if (window.crypto && crypto.randomUUID) {
        return crypto.randomUUID();
    }

    return Date.now().toString() + Math.random().toString(16).slice(2);
}

// Ürün ekle veya düzenle
function addProduct(event) {
    event.preventDefault();

    const product = {
        name: $("productName").value.trim(),
        barcode: $("barcode").value.trim(),
        category: $("category").value,
        expiry: $("expiryDate").value,
        reminder: $("reminderDate").value
    };

    if (!product.name || !product.expiry || !product.reminder) {
        alert("Lütfen gerekli alanları doldurun.");
        return;
    }

    if (!dateValue(product.expiry) || !dateValue(product.reminder)) {
        alert("Lütfen geçerli tarihler girin.");
        return;
    }

    if (product.reminder > product.expiry) {
        alert("Hatırlatma tarihi, son kullanma tarihinden sonra olamaz.");
        return;
    }

    if (editingId !== null) {
        products = products.map(item =>
            item.id === editingId
                ? { ...item, ...product }
                : item
        );

        alert("Ürün bilgileri güncellendi.");
    } else {
        products.push({
            id: createProductId(),
            ...product,
            checked: false
        });
    }

    saveData();
    cancelEdit();
    renderProducts();
}

// Ürünü düzenleme moduna al
function editProduct(id) {
    const product = products.find(item => item.id === id);

    if (!product) return;

    editingId = id;

    $("productName").value = product.name || "";
    $("barcode").value = product.barcode || "";
    $("category").value = product.category || "Genel";
    $("expiryDate").value = product.expiry || "";
    $("reminderDate").value = product.reminder || "";

    $("productFormTitle").textContent = "Ürün Düzenle";
    $("saveProductButton").textContent = "Değişiklikleri Kaydet";
    $("cancelEditButton").hidden = false;

    $("productForm").scrollIntoView({
        behavior: "smooth",
        block: "start"
    });

    $("productName").focus();
}

// Düzenlemeyi iptal et
function cancelEdit() {
    editingId = null;

    $("productForm").reset();

    $("productFormTitle").textContent = "Yeni Ürün Ekle";
    $("saveProductButton").textContent = "Ürünü Kaydet";
    $("cancelEditButton").hidden = true;
}

// Ürün sil
function deleteProduct(id) {
    const product = products.find(item => item.id === id);

    if (!product) return;

    if (confirm(product.name + " ürünü silinsin mi?")) {
        products = products.filter(item => item.id !== id);

        if (editingId === id) {
            cancelEdit();
        }

        saveData();
        renderProducts();
    }
}

// Kontrol edildi durumunu değiştir
function toggleChecked(id) {
    products = products.map(product =>
        product.id === id
            ? { ...product, checked: !product.checked }
            : product
    );

    saveData();
    renderProducts();
}

// Ürünün SKT durumunu belirle
function getProductStatus(product) {
    const days = dayDifference(product.expiry);

    if (days === null) {
        return {
            className: "status-danger",
            label: "Tarih bilgisi hatalı",
            badgeClass: "danger"
        };
    }

    if (days < 0) {
        return {
            className: "status-danger",
            label: Math.abs(days) + " gün önce süresi doldu",
            badgeClass: "danger"
        };
    }

    if (days === 0) {
        return {
            className: "status-today",
            label: "Bugün son gün!",
            badgeClass: "today"
        };
    }

    if (days <= 30) {
        return {
            className: "status-warning",
            label: days + " gün kaldı",
            badgeClass: "warning"
        };
    }

    return {
        className: "",
        label: days + " gün kaldı",
        badgeClass: ""
    };
}

// Ürünleri ekrana getir
function renderProducts() {
    const search = $("searchInput").value.toLocaleLowerCase("tr-TR");
    const category = $("filterCategory").value;
    const filter = $("filterExpiry").value;

    const filtered = products.filter(product => {
        const name = (product.name || "").toLocaleLowerCase("tr-TR");
        const barcode = String(product.barcode || "").toLocaleLowerCase("tr-TR");

        const matchesSearch =
            name.includes(search) || barcode.includes(search);

        const matchesCategory =
            !category || product.category === category;

        const days = dayDifference(product.expiry);

        let matchesExpiry = true;

        if (filter === "today") {
            matchesExpiry = days === 0;
        } else if (filter === "expired") {
            matchesExpiry = days !== null && days < 0;
        } else if (["7", "15", "30"].includes(filter)) {
            matchesExpiry =
                days !== null && days >= 0 && days <= Number(filter);
        }

        return matchesSearch && matchesCategory && matchesExpiry;
    });

    $("productList").innerHTML = filtered.length
        ? filtered.map(product => {
            const status = getProductStatus(product);
            const checked = Boolean(product.checked);

            return `
                <div class="product-card ${status.className} ${checked ? "status-checked" : ""}">
                    <h3>${escapeHTML(product.name)}</h3>

                    <p>Barkod: ${escapeHTML(product.barcode || "-")}</p>
                    <p>Reyon: ${escapeHTML(product.category || "-")}</p>
                    <p>SKT: ${formatDate(product.expiry)}</p>
                    <p>Hatırlatma: ${formatDate(product.reminder)}</p>

                    <span class="product-status ${status.badgeClass}">
                        ${escapeHTML(status.label)}
                    </span>

                    ${checked ? `
                        <span class="product-status checked">
                            Kontrol edildi
                        </span>
                    ` : ""}

                    <div class="product-actions">

                        <button type="button"
                            data-action="edit"
                            data-id="${escapeHTML(product.id)}">
                            Düzenle
                        </button>

                        <button type="button"
                            class="check-button"
                            data-action="check"
                            data-id="${escapeHTML(product.id)}">
                            ${checked ? "Kontrolü Kaldır" : "Kontrol Edildi"}
                        </button>

                        <button type="button"
                            class="delete-button"
                            data-action="delete"
                            data-id="${escapeHTML(product.id)}">
                            Sil
                        </button>

                    </div>
                </div>
            `;
        }).join("")
        : '<p class="empty-message">Aradığınız ürün bulunamadı.</p>';

    updateStats();
}

// Üst istatistikleri güncelle
function updateStats() {
    const expired = products.filter(product => {
        const days = dayDifference(product.expiry);
        return days !== null && days < 0;
    }).length;

    const soon = products.filter(product => {
        const days = dayDifference(product.expiry);
        return days !== null && days >= 0 && days <= 30;
    }).length;

    $("totalCount").textContent = products.length;
    $("soonCount").textContent = soon;
    $("expiredCount").textContent = expired;

    $("checkedCount").textContent =
        products.filter(product => product.checked).length;
}

// Ürün listesindeki butonları yönet
$("productList").addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");

    if (!button) return;

    const action = button.dataset.action;
    const id = button.dataset.id;

    if (action === "edit") {
        editProduct(id);
    } else if (action === "check") {
        toggleChecked(id);
    } else if (action === "delete") {
        deleteProduct(id);
    }
});

// Reyon silme butonlarını yönet
$("categoryList").addEventListener("click", event => {
    const button = event.target.closest('button[data-action="delete-category"]');

    if (button) {
        deleteCategory(button.dataset.category);
    }
});

// Olay bağlantıları
$("productForm").addEventListener("submit", addProduct);
$("addCategory").addEventListener("click", addCategory);
$("cancelEditButton").addEventListener("click", cancelEdit);

$("searchInput").addEventListener("input", renderProducts);
$("filterCategory").addEventListener("change", renderProducts);
$("filterExpiry").addEventListener("change", renderProducts);

// İlk açılış
updateCategories();
renderProducts();

// =====================================
// YEDEKLEME VE GERİ YÜKLEME
// =====================================

// JSON yedeği oluştur
function exportBackup() {
    const backup = {
        app: "Reyon SKT Takip",
        version: 1,
        exportedAt: new Date().toISOString(),
        products: products,
        categories: categories
    };

    const content = JSON.stringify(backup, null, 2);

    const blob = new Blob([content], {
        type: "application/json"
    });

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;

    const date = new Date().toISOString().slice(0, 10);
    link.download = `ReyonSKT-Yedek-${date}.json`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);

    $("backupMessage").textContent =
        "Yedek dosyası oluşturuldu. İndirdiğin dosyayı güvenli bir yerde sakla.";
}

// Yedek dosyasını kontrol et
function validateBackup(data) {
    if (
        !data ||
        !Array.isArray(data.products) ||
        !Array.isArray(data.categories)
    ) {
        return false;
    }

    const validCategories = data.categories.every(category =>
        typeof category === "string" && category.trim() !== ""
    );

    const validProducts = data.products.every(product =>
        product &&
        typeof product === "object" &&
        typeof product.name === "string" &&
        typeof product.expiry === "string" &&
        typeof product.reminder === "string"
    );

    return validCategories && validProducts;
}

// Yedek dosyasını geri yükle
async function importBackup(file) {
    if (!file) return;

    try {
        const text = await file.text();
        const data = JSON.parse(text);

        if (!validateBackup(data)) {
            alert("Bu dosya geçerli bir Reyon SKT yedeği değil.");
            return;
        }

        if (!confirm(
            "Geri yükleme mevcut ürün ve reyon kayıtlarının yerine geçecek. " +
            "Önce mevcut verilerinin yedeğini aldığından emin ol. Devam edilsin mi?"
        )) {
            return;
        }

        const restoredCategories = [...new Set(data.categories)];

        if (!restoredCategories.includes("Genel")) {
            restoredCategories.unshift("Genel");
        }

        const restoredProducts = data.products.map((product, index) => ({
            id: String(product.id || createProductId() + "-" + index),
            name: product.name,
            barcode: String(product.barcode || ""),
            category: restoredCategories.includes(product.category)
                ? product.category
                : "Genel",
            expiry: product.expiry,
            reminder: product.reminder,
            checked: Boolean(product.checked)
        }));

        // Eski verilerin üzerine yeni yedek yazılır
        products = restoredProducts;
        categories = restoredCategories;

        saveData();
        cancelEdit();
        updateCategories();
        renderProducts();

        $("backupMessage").textContent =
            "Yedek başarıyla geri yüklendi.";

        alert("Yedek başarıyla geri yüklendi.");
    } catch (error) {
        alert("Yedek dosyası okunamadı veya bozuk.");
    } finally {
        $("backupFile").value = "";
    }
}

// Yedekleme butonu
$("exportBackup").addEventListener("click", exportBackup);

// Geri yükleme butonu
$("importBackup").addEventListener("click", () => {
    $("backupFile").click();
});

// Dosya seçilince geri yükle
$("backupFile").addEventListener("change", event => {
    const file = event.target.files[0];

    if (file) {
        importBackup(file);
    }
});


// =====================================
// ÜRÜN RAPORLAMA
// =====================================

function updateReport() {
    const total = products.length;

    const expired = products.filter(product => {
        const days = dayDifference(product.expiry);
        return days !== null && days < 0;
    }).length;

    const soon = products.filter(product => {
        const days = dayDifference(product.expiry);
        return days !== null && days >= 0 && days <= 30;
    }).length;

    const checked = products.filter(product =>
        product.checked
    ).length;

    const waiting = total - checked;

    $("reportTotal").textContent = total;
    $("reportExpired").textContent = expired;
    $("reportSoon").textContent = soon;
    $("reportChecked").textContent = checked;
    $("reportWaiting").textContent = waiting;

    // Reyonlara göre ürün sayılarını hesapla
    const categoryCounts = categories.map(category => ({
        name: category,
        count: products.filter(product =>
            product.category === category
        ).length
    }));

    $("categoryReport").innerHTML = categoryCounts.length
        ? categoryCounts.map(item => `
            <div class="category-report-item">
                <span>${escapeHTML(item.name)}</span>
                <strong>${item.count} ürün</strong>
            </div>
        `).join("")
        : '<p class="empty-message">Henüz reyon bulunmuyor.</p>';
}

// Raporu ürün listesi her yenilendiğinde güncelle
const originalUpdateStats = updateStats;

updateStats = function() {
    originalUpdateStats();
    updateReport();
};

// İlk raporu oluştur
updateReport();

// ========================================
// BARKOD TANIMA VE YEREL ÜRÜN KATALOĞU
// ========================================

const BARCODE_KEY = "reyonBarcodeCatalog";

let barcodeCatalog = JSON.parse(
    localStorage.getItem(BARCODE_KEY) || "{}"
);

let barcodeStream = null;
let barcodeDetector = null;
let scannerActive = false;
let scannerTimer = null;

// Kataloğu kaydet
function saveBarcodeCatalog() {
    localStorage.setItem(
        BARCODE_KEY,
        JSON.stringify(barcodeCatalog)
    );
}

// Mevcut ürünlerden katalog oluştur veya güncelle
function syncBarcodeCatalog() {
    products.forEach(product => {
        const barcode = String(product.barcode || "").trim();

        if (!barcode) return;

        barcodeCatalog[barcode] = {
            name: product.name || "",
            category: product.category || "Genel"
        };
    });

    saveBarcodeCatalog();
}

// Barkodla ürün bul
function lookupBarcode() {
    const barcode = $("barcode").value.trim();

    if (!barcode) {
        $("barcodeMessage").textContent =
            "Barkod girilmedi.";
        return;
    }

    const found = barcodeCatalog[barcode];

    if (found) {
        $("productName").value = found.name || "";

        if (categories.includes(found.category)) {
            $("category").value = found.category;
        }

        $("barcodeMessage").textContent =
            "✓ Ürün tanındı: " + found.name +
            ". SKT tarihini girerek kaydedebilirsin.";

    } else {
        $("barcodeMessage").textContent =
            "Bu barkod katalogda bulunamadı. Ürün adını ve reyonunu manuel gir. Kaydettikten sonra tanınacak.";
    }
}


 // ========================================
 // ZXING GELİŞMİŞ BARKOD KAMERA SİSTEMİ
 // ========================================



let zxingReader = null;
let zxingControls = null;

// Kamerayı kapat
function stopBarcodeScanner() {
    scannerActive = false;

    if (zxingControls) {
        zxingControls.stop();
        zxingControls = null;
    }

    const video = $("scannerVideo");

    if (video) {
        video.pause();
        video.srcObject = null;
    }

    $("scannerBox").hidden = true;
}

// Kamerayı başlat
async function startBarcodeScanner() {

    if (!window.ZXingBrowser || !window.ZXing) {
        alert("Barkod kütüphanesi yüklenemedi.");
        return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
        alert("Kamera için Live Server kullanmalısın.");
        return;
    }

    try {
        stopBarcodeScanner();

        const video = $("scannerVideo");

        video.autoplay = true;
        video.playsInline = true;
        video.muted = true;

        $("scannerBox").hidden = false;
        $("barcodeMessage").textContent = "Kamera hazırlanıyor...";

        scannerActive = true;

        const hints = new Map();

        hints.set(ZXing.DecodeHintType.TRY_HARDER, true);

        hints.set(
            ZXing.DecodeHintType.POSSIBLE_FORMATS,
            [
                ZXing.BarcodeFormat.EAN_13,
                ZXing.BarcodeFormat.EAN_8,
                ZXing.BarcodeFormat.UPC_A,
                ZXing.BarcodeFormat.UPC_E,
                ZXing.BarcodeFormat.CODE_128,
                ZXing.BarcodeFormat.CODE_39,
                ZXing.BarcodeFormat.ITF,
                ZXing.BarcodeFormat.CODABAR
            ]
        );

        zxingReader =
            new ZXingBrowser.BrowserMultiFormatReader(hints);

        $("barcodeMessage").textContent =
            "Barkod aranıyor. Kamerayı ürüne doğrult.";

        zxingControls = await zxingReader.decodeFromConstraints(
            {
                audio: false,
                video: {
                    facingMode: "user",
                    width: { ideal: 1280 },
                    height: { ideal: 720 },
                    frameRate: { ideal: 30 }
                }
            },
            video,
            (result, error, controls) => {

                if (!scannerActive) return;

                if (result) {
                    const value = result.getText().trim();

                    if (!value) return;

                    $("barcode").value = value;
                    lookupBarcode();

                    $("barcodeMessage").textContent =
                        "✓ Barkod okundu: " + value;

                    scannerActive = false;

                    if (controls) {
                        controls.stop();
                    }

                    zxingControls = null;

                    video.pause();
                    video.srcObject = null;

                    $("scannerBox").hidden = true;

                    console.log("OKUNAN BARKOD:", value);
                }
            }
        );

        // Kamera açıldıktan sonra odaklama desteğini kontrol et
        const videoTrack = video.srcObject?.getVideoTracks()[0];

        if (videoTrack && videoTrack.getCapabilities) {
            const capabilities = videoTrack.getCapabilities();
            // Kamera keskinliğini artırmayı dene
if (
    capabilities.sharpness &&
    videoTrack.applyConstraints
) {
    try {
        await videoTrack.applyConstraints({
            advanced: [
                { sharpness: capabilities.sharpness.max }
            ]
        });

        console.log("Kamera keskinliği artırıldı.");
    } catch (error) {
        console.warn("Keskinlik ayarlanamadı:", error);
    }
}

            console.log("Kamera özellikleri:", capabilities);

            if (
                capabilities.focusMode &&
                capabilities.focusMode.includes("continuous")
            ) {
                try {
                    await videoTrack.applyConstraints({
                        advanced: [
                            { focusMode: "continuous" }
                        ]
                    });

                    console.log("Otomatik odaklama etkin.");
                } catch (focusError) {
                    console.warn("Odaklama ayarlanamadı:", focusError);
                }
            } else {
                console.log("Kamera sürekli otomatik odaklamayı desteklemiyor.");
            }
        }

    } catch (error) {
        stopBarcodeScanner();

        console.error("Kamera hatası:", error);

        alert(
            "Kamera başlatılamadı: " +
            (error.message || "Bilinmeyen hata")
        );
    }
}

// Kamera butonları
$("startScanner").addEventListener("click", startBarcodeScanner);
$("stopScanner").addEventListener("click", stopBarcodeScanner);

// Elle barkod girildiğinde katalogda ara
$("barcode").addEventListener("change", lookupBarcode);

$("barcode").addEventListener("keydown", event => {
    if (event.key === "Enter") {
        event.preventDefault();
        lookupBarcode();
    }
});

// Sayfadan ayrılırken kamerayı kapat
window.addEventListener("pagehide", stopBarcodeScanner);

// Eski ürünleri kataloğa aktar
syncBarcodeCatalog();

// Ürün kaydedildikten sonra kataloğu güncelle
$("productForm").addEventListener("submit", () => {
    syncBarcodeCatalog();
});

// ========================================
// BİLDİRİM VE SKT HATIRLATMA SİSTEMİ
// ========================================

const NOTIFICATION_KEY = "reyonNotificationHistory";

let notificationHistory = JSON.parse(
    localStorage.getItem(NOTIFICATION_KEY) || "{}"
);

// Bildirim geçmişini kaydet
function saveNotificationHistory() {
    localStorage.setItem(
        NOTIFICATION_KEY,
        JSON.stringify(notificationHistory)
    );
}

// Bildirim izninin durumunu ekrana yaz
function updateNotificationPermission() {
    const status = $("notificationStatus");

    if (!("Notification" in window)) {
        status.textContent =
            "Bu tarayıcı bildirimleri desteklemiyor.";
        return;
    }

    if (Notification.permission === "granted") {
        status.textContent = "✓ Bildirimler etkin.";
    } else if (Notification.permission === "denied") {
        status.textContent =
            "Bildirim izni engellenmiş. Tarayıcı ayarlarından izin vermelisin.";
    } else {
        status.textContent =
            "Bildirim izni henüz verilmedi.";
    }
}

// Bildirim izni iste
async function enableNotifications() {
    if (!("Notification" in window)) {
        alert("Tarayıcın bildirimleri desteklemiyor.");
        return;
    }

    const permission = await Notification.requestPermission();

    updateNotificationPermission();

    if (permission === "granted") {
        alert("Bildirim izni etkinleştirildi.");
        checkNotifications();
    } else {
        alert("Bildirim izni verilmedi.");
    }
}

// Hatırlatma listesini oluştur
function updateNotificationList() {
    const today = [];
    const missed = [];

    products.forEach(product => {
        if (!product.reminder || product.checked) return;

        const days = dayDifference(product.reminder);

        if (days === 0) {
            today.push(product);
        } else if (days < 0) {
            missed.push(product);
        }
    });

    $("notificationToday").textContent = today.length;
    $("notificationMissed").textContent = missed.length;

    const list = [...today, ...missed];

    $("notificationList").innerHTML = list.length
        ? list.map(product => {
            const days = dayDifference(product.reminder);

            return `
                <div class="category-report-item">
                    <span>
                        <strong>${escapeHTML(product.name)}</strong>
                        <br>
                        ${days === 0
                            ? "Bugün hatırlatılacak"
                            : Math.abs(days) + " gün önce hatırlatılmalıydı"}
                    </span>

                    <strong>${formatDate(product.reminder)}</strong>
                </div>
            `;
        }).join("")
        : '<p class="empty-message">Bekleyen hatırlatma yok.</p>';
}


// Bildirimleri kontrol et
async function checkNotifications() {

    updateNotificationList();

    if (
        !("Notification" in window) ||
        Notification.permission !== "granted"
    ) {
        return;
    }

    const today = new Date();

    const todayKey =
        today.getFullYear() + "-" +
        String(today.getMonth() + 1).padStart(2, "0") + "-" +
        String(today.getDate()).padStart(2, "0");

    for (const product of products) {

        if (!product.reminder || product.checked) {
            continue;
        }

        const days = dayDifference(product.reminder);

        if (days !== 0) {
            continue;
        }

        const notificationId = product.id + "_" + todayKey;

        if (notificationHistory[notificationId]) {
            continue;
        }

        const notificationOptions = {
            body: product.name +
                " ürünü için hatırlatma tarihi bugün.",
            tag: notificationId
        };

        try {

            if (serviceWorkerRegistration) {

                await serviceWorkerRegistration.showNotification(
                    "Reyon SKT Takip",
                    notificationOptions
                );

            } else {

                new Notification(
                    "Reyon SKT Takip",
                    notificationOptions
                );

            }

            notificationHistory[notificationId] = true;
            saveNotificationHistory();

        } catch (error) {

            console.error(
                "Bildirim gönderilemedi:",
                error
            );

        }
    }
}
// Bildirim butonu
$("enableNotifications").addEventListener(
    "click",
    enableNotifications
);

// İlk açılışta bildirim durumunu kontrol et
updateNotificationPermission();
checkNotifications();

// Uygulama açık kaldığı sürece kontrol et
setInterval(checkNotifications, 60000);
// ========================================
// PWA SERVICE WORKER KAYDI
// ========================================

async function registerServiceWorker() {

    if (!("serviceWorker" in navigator)) {
        console.warn("Service Worker desteklenmiyor.");
        return;
    }

    try {

        await navigator.serviceWorker.register("./sw.js");

        serviceWorkerRegistration =
            await navigator.serviceWorker.ready;

        console.log(
            "PWA hazır:",
            serviceWorkerRegistration.scope
        );

    } catch (error) {

        console.error(
            "PWA kaydı başarısız:",
            error
        );

    }
}

registerServiceWorker();