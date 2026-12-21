const SUPABASE_CONFIG = {
  url: "https://dgvnfddzkpllxiwuzkho.supabase.co",
  anonKey: "sb_publishable_6nchA-YE_n6XvfYF-uBXUw_vvSW9WS4",
};

const isSupabaseConfigured = () =>
  SUPABASE_CONFIG.url.startsWith("https://") &&
  !SUPABASE_CONFIG.url.includes("xyzcompany") &&
  SUPABASE_CONFIG.anonKey.length > 20;

let supabaseClient = null;
if (window.supabase && isSupabaseConfigured()) {
  try {
    supabaseClient = window.supabase.createClient(
      SUPABASE_CONFIG.url,
      SUPABASE_CONFIG.anonKey,
      {
        global: {
          fetch: (url, options = {}) =>
            fetch(url, { ...options, cache: "no-store" }),
        },
      },
    );
  } catch (err) {
    console.warn("Gagal menginisialisasi Supabase client:", err);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  // Theme toggle
  const themeToggle = document.getElementById("theme-toggle");
  const themeIcon = document.getElementById("theme-icon");
  const rootElement = document.documentElement;

  function applyTheme(theme) {
    if (theme === "dark") {
      rootElement.setAttribute("data-theme", "dark");
      if (themeIcon) themeIcon.className = "fa-solid fa-sun";
    } else {
      rootElement.removeAttribute("data-theme");
      if (themeIcon) themeIcon.className = "fa-solid fa-moon";
    }
  }

  const savedTheme = localStorage.getItem("eksis_theme");
  const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  applyTheme(savedTheme || (prefersDark ? "dark" : "light"));

  themeToggle?.addEventListener("click", () => {
    const next = rootElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
    localStorage.setItem("eksis_theme", next);
  });

  // Mobile nav
  const mobileToggle = document.getElementById("mobile-toggle");
  const navLinks = document.getElementById("nav-links");
  mobileToggle?.addEventListener("click", () => navLinks?.classList.toggle("open"));
  navLinks?.querySelectorAll("a").forEach((a) =>
    a.addEventListener("click", () => navLinks.classList.remove("open")),
  );

  // Scroll progress bar
  const progressBar = document.getElementById("scroll-progress");
  window.addEventListener("scroll", () => {
    if (!progressBar) return;
    const h = document.documentElement;
    const max = h.scrollHeight - h.clientHeight;
    progressBar.style.width = max > 0 ? `${(h.scrollTop / max) * 100}%` : "0%";
  });

  // Filter project
  const filterButtons = document.querySelectorAll(".filter-btn");
  const projectCards = document.querySelectorAll(".project-card");
  filterButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const filter = btn.dataset.filter;
      filterButtons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      projectCards.forEach((card) => {
        card.style.display =
          filter === "all" || card.dataset.category === filter ? "flex" : "none";
      });
    });
  });

  // Char counter
  const messageTextarea = document.getElementById("message");
  const charCounter = document.getElementById("char-count");
  const updateCounter = () => {
    if (messageTextarea && charCounter) {
      charCounter.textContent = `${messageTextarea.value.length} / 1000`;
    }
  };
  messageTextarea?.addEventListener("input", updateCounter);
  updateCounter();

  // Helpers
  const maskEmail = (email) => {
    if (!email || !email.includes("@")) return "anonymized";
    const [u, d] = email.split("@");
    return `${u.charAt(0)}***@${d}`;
  };

  const escapeHTML = (str) =>
    String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");

  const formatDate = (iso) => {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "Baru saja";
    const months = ["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
    const p = (n) => String(n).padStart(2, "0");
    return `${p(d.getDate())} ${months[d.getMonth()]} ${d.getFullYear()}, ${p(d.getHours())}:${p(d.getMinutes())}`;
  };

  // Guestbook (maks 3 pesan terbaru dari Supabase)
  const messageListContainer = document.getElementById("message-list");
  const refreshBtn = document.getElementById("refresh-messages");

  function renderMessages(items, notice = "", isError = false) {
    if (!messageListContainer) return;
    const noticeHtml = notice
      ? `<p style="font-size:0.84rem; color:${isError ? "#dc2626" : "var(--muted)"}; margin-bottom:0.5rem;">${escapeHTML(notice)}</p>`
      : "";

    if (!items || items.length === 0) {
      messageListContainer.innerHTML =
        noticeHtml + '<p class="muted-italic">Belum ada pesan tersimpan.</p>';
      return;
    }

    messageListContainer.innerHTML =
      noticeHtml +
      items
        .map(
          (msg) => `
      <div class="msg-item">
        <div class="msg-meta">
          <strong>${escapeHTML(msg.name)} <span style="font-weight:400;">(${escapeHTML(maskEmail(msg.email))})</span></strong>
          <span>${formatDate(msg.created_at)}</span>
        </div>
        <div class="msg-body">${escapeHTML(msg.message).replace(/\n/g, "<br>")}</div>
      </div>`,
        )
        .join("");
  }

  async function loadMessages() {
    if (!supabaseClient) {
      renderMessages([], "Supabase belum dikonfigurasi.", true);
      return;
    }
    try {
      const { data, error } = await supabaseClient
        .from("messages")
        .select("id, name, email, message, created_at")
        .order("created_at", { ascending: false, nullsFirst: false })
        .order("id", { ascending: false })
        .limit(3);

      if (error) throw error;
      renderMessages(data);
    } catch (err) {
      console.error("Gagal memuat pesan dari Supabase:", err);
      renderMessages([], `Gagal membaca Supabase (${err?.message || "Unknown error"}).`, true);
    }
  }

  loadMessages();
  refreshBtn?.addEventListener("click", loadMessages);
  window.addEventListener("pageshow", loadMessages);

  if (supabaseClient) {
    supabaseClient
      .channel("public:messages")
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, loadMessages)
      .subscribe();
  }

  // Form submit
  const contactForm = document.getElementById("contact-form");
  const alertBox = document.getElementById("contact-alert");
  const alertText = document.getElementById("contact-alert-text");
  const closeAlertBtn = document.getElementById("close-alert");
  const submitBtn = document.getElementById("submit-btn");

  const showAlert = (msg, type = "success") => {
    if (!alertBox || !alertText) return;
    alertText.textContent = msg;
    alertBox.style.display = "flex";
    alertBox.style.background = type === "error" ? "#fef2f2" : "var(--card)";
    alertBox.style.color = type === "error" ? "#991b1b" : "var(--text)";
    setTimeout(() => (alertBox.style.display = "none"), 6000);
  };

  closeAlertBtn?.addEventListener("click", () => {
    if (alertBox) alertBox.style.display = "none";
  });

  contactForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("name")?.value.trim() || "";
    const email = document.getElementById("email")?.value.trim() || "";
    const message = document.getElementById("message")?.value.trim() || "";

    if (name.length < 2) return showAlert("Nama lengkap minimal 2 karakter.", "error");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showAlert("Format email tidak valid.", "error");
    if (message.length < 5) return showAlert("Pesan minimal 5 karakter.", "error");

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Mengirim...';
    }

    try {
      const { error } = await supabaseClient.from("messages").insert([{ name, email, message }]);
      if (error) throw error;
      showAlert(`Terima kasih, ${name}! Pesanmu berhasil terkirim.`);
      contactForm.reset();
      updateCounter();
      await loadMessages();
    } catch (err) {
      showAlert(`Gagal mengirim pesan (${err?.message || "Unknown error"}).`, "error");
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Kirim Pesan';
      }
    }
  });
});