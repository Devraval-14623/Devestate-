const menuButton = document.querySelector(".menu-toggle");
const mainNav = document.querySelector(".main-nav");
const inquiryForm = document.querySelector("#inquiry-form");
const inquiryFeedback = document.querySelector("#inquiry-feedback");
const adminPanel = document.querySelector("#admin");
const adminLogin = document.querySelector("#admin-login");
const adminWorkspace = document.querySelector("#admin-workspace");
const adminFeedback = document.querySelector("#admin-feedback");
const adminLogout = document.querySelector("#admin-logout");
const projectsList = document.querySelector("#admin-projects-list");
const propertiesList = document.querySelector("#admin-properties-list");
const inquiriesList = document.querySelector("#admin-inquiries-list");
const projectSelect = document.querySelector("#property-project");
const liveListings = document.querySelector("#live-listings");
const liveContentError = document.querySelector("#live-content-error");
const publicProjectsSection = document.querySelector("#public-projects");
const publicPropertiesSection = document.querySelector("#public-properties");
const publicProjectCards = document.querySelector("#public-project-cards");
const publicPropertyCards = document.querySelector("#public-property-cards");
const chatbotPanel = document.querySelector("#chatbot-panel");
const chatbotToggle = document.querySelector("#chatbot-toggle");
const chatbotClose = document.querySelector("#chatbot-close");
const chatbotForm = document.querySelector("#chatbot-form");
const chatbotInput = document.querySelector("#chatbot-input");
const chatbotMessages = document.querySelector("#chatbot-messages");
let adminProjects = [];
let adminProperties = [];

const config = window.DEV_ESTATE_SUPABASE;
const configIsReady = Boolean(
  config &&
  config.url &&
  config.anonKey &&
  !config.url.includes("YOUR_PROJECT") &&
  !config.anonKey.includes("YOUR_PUBLIC"),
);
const supabaseFactory = window.supabase && window.supabase.createClient;
let supabaseClient = null;
if (configIsReady && supabaseFactory) {
  try {
    if (new URL(config.url).protocol !== "https:") {
      throw new Error("The Supabase project URL must use HTTPS.");
    }
    supabaseClient = supabaseFactory(config.url, config.anonKey);
  } catch (error) {
    console.error("Could not initialize Supabase:", error);
  }
}

function setFeedback(element, message, tone) {
  element.textContent = message;
  element.className = tone ? `${element.className.split(" ")[0]} is-${tone}` : element.className.split(" ")[0];
  element.hidden = !message;
}

function describeError(error) {
  console.error(error);
  return error && error.message ? error.message : "An unexpected error occurred. Please try again.";
}

function describeInquiryError(error) {
  if (
    error &&
    (error.code === "PGRST205" ||
      (typeof error.message === "string" && error.message.includes("public.dev_estate_inquiries")))
  ) {
    return "Inquiry storage is not initialized. In your Supabase dashboard, open SQL Editor and run Devestate/supabase-setup.sql, then retry. If you have just run it, wait a minute and try again.";
  }
  return describeError(error);
}

function getFaqAnswer(question) {
  const text = question.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").trim();
  if (/\b(hi|hello|hey|good morning|good afternoon)\b/.test(text)) {
    return "Hello! Are you looking to buy, sell, or rent? I can also share our office location or phone number.";
  }
  if (/\b(call|phone|mobile|number|contact|email|speak)\b/.test(text)) {
    return "Call Dev Estate at +91 93740 93975 or +91 99240 93975, or email vinodraval975@gmail.com.";
  }
  if (/\b(map|direction|address|location|office|visit|where)\b/.test(text)) {
    return "Our office is at 40/469, Paras Nagar, near Parasnagar A.M.T.S. Bus Stand, Sola Road, Naranpura, Ahmedabad, Gujarat 380063. Use the Open map button in the location section for directions.";
  }
  if (/\b(listing|property|commercial|hotel|office space|parking|square feet|sq ?ft|area|available|availability|price)\b/.test(text)) {
    return "The website describes a commercial space of about 7,250 sq. ft. near Geeta Mandir S.T. Stand, with parking details stated in the listing. Details and availability have not been independently verified; please call Dev Estate to confirm current terms.";
  }
  if (/\b(buy|purchase|sell|sale|rent|residential|service)\b/.test(text)) {
    return "Dev Estate helps with residential and commercial property for sale, purchase, and rent in Ahmedabad. Share your requirements using the inquiry form or call us.";
  }
  if (/\b(inquiry|enquir|message|form|help|human|agent)\b/.test(text)) {
    return "You can send your name, phone number, and requirements through the inquiry form on this page. For direct help, call +91 93740 93975.";
  }
  return "I can answer questions about buying, selling, renting, the listed property, our Ahmedabad office, or how to contact us. For anything else, call +91 93740 93975.";
}

function appendChatMessage(message, type) {
  const item = document.createElement("p");
  item.className = `chatbot-message chatbot-${type}`;
  item.textContent = message;
  chatbotMessages.append(item);
  while (chatbotMessages.children.length > 40) chatbotMessages.firstElementChild.remove();
  chatbotMessages.scrollTop = chatbotMessages.scrollHeight;
}

function setChatbotOpen(open) {
  chatbotPanel.hidden = !open;
  chatbotToggle.setAttribute("aria-expanded", String(open));
  if (open) chatbotInput.focus();
  else chatbotToggle.focus();
}

chatbotToggle.addEventListener("click", () => setChatbotOpen(chatbotPanel.hidden));
chatbotClose.addEventListener("click", () => setChatbotOpen(false));
chatbotForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const question = chatbotInput.value.trim();
  if (!question) return;

  appendChatMessage(question, "question");
  appendChatMessage(getFaqAnswer(question), "answer");
  chatbotForm.reset();
  chatbotInput.focus();
});
chatbotPanel.addEventListener("keydown", (event) => {
  if (event.key === "Escape") setChatbotOpen(false);
});

function isAdminRoute() {
  return window.location.hash === "#admin";
}

function showLogin(message, tone) {
  adminLogin.hidden = false;
  adminWorkspace.hidden = true;
  adminLogout.hidden = true;
  if (message) setFeedback(adminFeedback, message, tone || "info");
}

function hideAdminRoute() {
  adminPanel.hidden = true;
}

function openAdminRoute() {
  adminPanel.hidden = false;
  if (!supabaseClient) {
    showLogin(
      "Admin access is not configured yet. Finish the Supabase setup in SETUP.md before signing in.",
      "error",
    );
    adminLogin.hidden = true;
    return;
  }

  supabaseClient.auth.getSession().then(async ({ data, error }) => {
    if (error) {
      showLogin(`Unable to check your sign-in: ${error.message}`, "error");
      return;
    }

    if (data.session) {
      await authorizeAdmin();
    } else {
      showLogin("Sign in with an authorized Dev Estate admin account.");
    }
  }).catch((error) => {
    showLogin(`Unable to check your sign-in: ${describeError(error)}`, "error");
  });
}

function syncAdminRoute() {
  if (isAdminRoute()) openAdminRoute();
  else hideAdminRoute();
}

function addText(parent, tagName, text, className) {
  const element = document.createElement(tagName);
  element.textContent = text || "";
  if (className) element.className = className;
  parent.append(element);
  return element;
}

function addDeleteButton(parent, resource, id, label) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "admin-delete";
  button.dataset.deleteResource = resource;
  button.dataset.recordId = id;
  button.textContent = "Delete";
  button.setAttribute("aria-label", `Delete ${label}`);
  parent.append(button);
}

function addEditButton(parent, resource, id, label) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "admin-edit";
  button.dataset.editResource = resource;
  button.dataset.recordId = id;
  button.textContent = "Edit";
  button.setAttribute("aria-label", `Edit ${label}`);
  parent.append(button);
}

function createLiveCard({ title, location, description, imageUrl, metadata }) {
  const card = document.createElement("article");
  card.className = "live-card";

  if (isSafeImageUrl(imageUrl)) {
    const image = document.createElement("img");
    image.className = "live-card-image";
    image.src = imageUrl;
    image.alt = title;
    image.loading = "lazy";
    image.addEventListener("error", () => image.remove(), { once: true });
    card.append(image);
  }

  const content = document.createElement("div");
  content.className = "live-card-content";
  addText(content, "h5", title);
  if (metadata) addText(content, "p", metadata, "live-card-meta");
  if (location) addText(content, "p", location);
  if (description) addText(content, "p", description);

  const link = document.createElement("a");
  link.className = "live-card-action";
  link.href = "#contact";
  link.textContent = "Enquire about this";
  content.append(link);
  card.append(content);
  return card;
}

function isSafeImageUrl(value) {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function formatCurrency(value) {
  if (value === null || value === undefined || value === "") return "";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

function setLiveContentError(message) {
  liveContentError.textContent = message;
  liveContentError.hidden = !message;
  liveListings.hidden = !message;
}

async function loadPublicListings() {
  if (!supabaseClient) return;

  const [projectsResult, propertiesResult] = await Promise.all([
    supabaseClient
      .from("dev_estate_projects")
      .select("id, title, description, location, image_url")
      .eq("visibility", "public")
      .eq("status", "published")
      .order("created_at", { ascending: false }),
    supabaseClient
      .from("dev_estate_properties")
      .select("id, title, property_type, transaction_type, price, area_sqft, bedrooms, bathrooms, parking, location, address, description, image_url")
      .eq("visibility", "public")
      .eq("status", "published")
      .order("created_at", { ascending: false }),
  ]);

  if (projectsResult.error || propertiesResult.error) {
    const error = projectsResult.error || propertiesResult.error;
    console.error("Could not load published properties/projects:", error);
    setLiveContentError("Additional listings are temporarily unavailable. Please contact Dev Estate to confirm current availability.");
    return;
  }

  publicProjectCards.replaceChildren();
  publicPropertyCards.replaceChildren();

  for (const project of projectsResult.data) {
    publicProjectCards.append(createLiveCard({
      title: project.title,
      location: project.location,
      description: project.description,
      imageUrl: project.image_url,
      metadata: "Project",
    }));
  }

  for (const property of propertiesResult.data) {
    const details = [
      property.property_type,
      property.transaction_type,
      property.area_sqft ? `${Number(property.area_sqft).toLocaleString("en-IN")} sq. ft.` : "",
      property.bedrooms ? `${property.bedrooms} bed` : "",
      property.bathrooms ? `${property.bathrooms} bath` : "",
    ].filter(Boolean).join(" · ");

    publicPropertyCards.append(createLiveCard({
      title: property.title,
      location: property.location || property.address,
      description: property.description,
      imageUrl: property.image_url,
      metadata: [formatCurrency(property.price), details, property.parking].filter(Boolean).join(" · "),
    }));
  }

  publicProjectsSection.hidden = projectsResult.data.length === 0;
  publicPropertiesSection.hidden = propertiesResult.data.length === 0;
  liveListings.hidden = projectsResult.data.length === 0 && propertiesResult.data.length === 0;
  setLiveContentError("");
}

function renderProjectRecord(project) {
  const record = document.createElement("article");
  record.className = "admin-record";
  addText(record, "h4", project.title);
  addText(record, "p", project.location || "No location provided");
  addText(record, "p", `${project.visibility.replace("_", " ")} · ${project.status}`, "admin-record-meta");
  const controls = document.createElement("div");
  controls.className = "admin-record-controls";
  addEditButton(controls, "projects", project.id, project.title);
  addDeleteButton(controls, "projects", project.id, project.title);
  record.append(controls);
  return record;
}

function renderPropertyRecord(property, projectNames) {
  const record = document.createElement("article");
  record.className = "admin-record";
  addText(record, "h4", property.title);
  addText(record, "p", [property.location, projectNames.get(property.project_id)].filter(Boolean).join(" · ") || "No location provided");
  addText(record, "p", `${property.visibility.replace("_", " ")} · ${property.status}`, "admin-record-meta");
  const controls = document.createElement("div");
  controls.className = "admin-record-controls";
  addEditButton(controls, "properties", property.id, property.title);
  addDeleteButton(controls, "properties", property.id, property.title);
  record.append(controls);
  return record;
}

function renderInquiryRecord(inquiry) {
  const record = document.createElement("article");
  record.className = "admin-record";
  addText(record, "h4", inquiry.full_name);
  addText(record, "p", inquiry.phone);
  if (inquiry.email) addText(record, "p", inquiry.email);
  if (inquiry.interest) addText(record, "p", `Interest: ${inquiry.interest}`);
  addText(record, "p", inquiry.message);
  addText(record, "p", new Date(inquiry.created_at).toLocaleString(), "admin-record-meta");

  const controls = document.createElement("div");
  controls.className = "admin-record-controls";
  const status = document.createElement("select");
  status.setAttribute("aria-label", `Inquiry status for ${inquiry.full_name}`);
  status.dataset.inquiryStatus = inquiry.id;
  for (const value of ["new", "contacted", "closed"]) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value.charAt(0).toUpperCase() + value.slice(1);
    option.selected = value === inquiry.status;
    status.append(option);
  }
  controls.append(status);
  addDeleteButton(controls, "inquiries", inquiry.id, "inquiry");
  record.append(controls);
  return record;
}

function renderRecords(container, records, renderRecord, emptyMessage) {
  container.replaceChildren();
  if (records.length === 0) {
    addText(container, "p", emptyMessage, "admin-empty");
    return;
  }
  for (const record of records) container.append(renderRecord(record));
}

function renderProjectOptions(projects) {
  const previousValue = projectSelect.value;
  projectSelect.replaceChildren();
  const noProject = document.createElement("option");
  noProject.value = "";
  noProject.textContent = "No project";
  projectSelect.append(noProject);

  for (const project of projects) {
    const option = document.createElement("option");
    option.value = project.id;
    option.textContent = project.title;
    projectSelect.append(option);
  }

  if (projects.some((project) => project.id === previousValue)) {
    projectSelect.value = previousValue;
  }
}

async function loadAdminRecords() {
  const [projectsResult, propertiesResult, inquiriesResult] = await Promise.all([
    supabaseClient.from("dev_estate_projects").select("*").order("created_at", { ascending: false }),
    supabaseClient.from("dev_estate_properties").select("*").order("created_at", { ascending: false }),
    supabaseClient.from("dev_estate_inquiries").select("*").order("created_at", { ascending: false }),
  ]);

  const error = projectsResult.error || propertiesResult.error || inquiriesResult.error;
  if (error) {
    throw new Error(`Could not load admin records: ${error.message}`);
  }

  const projects = projectsResult.data || [];
  const properties = propertiesResult.data || [];
  const inquiries = inquiriesResult.data || [];
  adminProjects = projects;
  adminProperties = properties;
  const projectNames = new Map(projects.map((project) => [project.id, project.title]));

  renderProjectOptions(projects);
  renderRecords(projectsList, projects, renderProjectRecord, "No projects yet.");
  renderRecords(propertiesList, properties, (property) => renderPropertyRecord(property, projectNames), "No properties yet.");
  renderRecords(inquiriesList, inquiries, renderInquiryRecord, "No inquiries yet.");
}

async function authorizeAdmin() {
  const { data, error } = await supabaseClient.rpc("dev_estate_is_admin");
  if (error) {
    await supabaseClient.auth.signOut();
    showLogin(`Could not verify admin access: ${error.message}`, "error");
    return;
  }

  if (data !== true) {
    await supabaseClient.auth.signOut();
    showLogin("This account is not authorized for the Dev Estate admin panel.", "error");
    return;
  }

  adminLogin.hidden = true;
  adminWorkspace.hidden = false;
  adminLogout.hidden = false;
  setFeedback(adminFeedback, "Signed in. Changes are protected by database access rules.", "success");

  try {
    await loadAdminRecords();
  } catch (error) {
    setFeedback(adminFeedback, `Unable to load admin records: ${describeError(error)}`, "error");
  }
}

function resetAdminForm(form, buttonLabel) {
  form.reset();
  form.elements.namedItem("id").value = "";
  form.querySelector('button[type="submit"]').innerHTML = `${buttonLabel} <span aria-hidden="true">⟶</span>`;
  form.querySelector("[data-cancel-edit]").hidden = true;
}

function startEditing(resource, id) {
  const records = resource === "projects" ? adminProjects : adminProperties;
  const record = records.find((item) => item.id === id);
  const form = document.querySelector(resource === "projects" ? "#project-form" : "#property-form");
  if (!record || !form) return;

  for (const [name, value] of Object.entries(record)) {
    const field = form.elements.namedItem(name);
    if (field && "value" in field) field.value = value === null ? "" : value;
  }

  form.querySelector('button[type="submit"]').innerHTML = `Update ${resource === "projects" ? "project" : "property"} <span aria-hidden="true">⟶</span>`;
  form.querySelector("[data-cancel-edit]").hidden = false;
  form.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function saveAdminRecord(form, table, record, successMessage) {
  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  try {
    const { id, ...values } = record;
    const request = id
      ? supabaseClient.from(table).update(values).eq("id", id)
      : supabaseClient.from(table).insert(values);
    const { error } = await request;
    if (error) throw error;
    resetAdminForm(form, table === "projects" ? "Save project" : "Save property");
    setFeedback(adminFeedback, successMessage, "success");
    await loadAdminRecords();
    await loadPublicListings();
  } catch (error) {
    setFeedback(adminFeedback, `Could not save this ${table === "projects" ? "project" : "property"}: ${describeError(error)}`, "error");
  } finally {
    submitButton.disabled = false;
  }
}

async function deleteAdminRecord(button) {
  const tables = {
    projects: "projects",
    properties: "properties",
    inquiries: "inquiries",
  };
  const table = tables[button.dataset.deleteResource];
  const recordId = button.dataset.recordId;
  if (!table || !recordId) return;
  if (!window.confirm("Delete this record? This cannot be undone.")) return;

  button.disabled = true;
  try {
    const { error } = await supabaseClient.from(table).delete().eq("id", recordId);
    if (error) throw error;
    setFeedback(adminFeedback, "Record deleted.", "success");
    await loadAdminRecords();
    await loadPublicListings();
  } catch (error) {
    setFeedback(adminFeedback, `Could not delete the record: ${describeError(error)}`, "error");
    button.disabled = false;
  }
}

menuButton.addEventListener("click", () => {
  const isExpanded = menuButton.getAttribute("aria-expanded") === "true";
  menuButton.setAttribute("aria-expanded", String(!isExpanded));
  menuButton.setAttribute("aria-label", isExpanded ? "Open menu" : "Close menu");
  mainNav.classList.toggle("is-open", !isExpanded);
});

mainNav.addEventListener("click", (event) => {
  if (event.target.closest("a")) {
    menuButton.setAttribute("aria-expanded", "false");
    menuButton.setAttribute("aria-label", "Open menu");
    mainNav.classList.remove("is-open");
  }
});

inquiryForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!inquiryForm.reportValidity()) return;

  if (!supabaseClient) {
    setFeedback(inquiryFeedback, "Inquiry storage is not configured yet. Please call Dev Estate at +91 93740 93975.", "error");
    return;
  }

  const formData = new FormData(inquiryForm);
  const fullName = String(formData.get("name") || "").trim();
  const phone = String(formData.get("phone") || "").trim();
  const email = String(formData.get("email") || "").trim();
  const message = String(formData.get("message") || "").trim();
  if (!fullName || !phone || !message) {
    setFeedback(inquiryFeedback, "Please complete all required fields.", "error");
    return;
  }

  const button = inquiryForm.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = "Sending…";

  try {
    const { error } = await supabaseClient.from("dev_estate_inquiries").insert({
      full_name: fullName,
      phone,
      email,
      interest: String(formData.get("interest") || "").trim(),
      message,
    });
    if (error) throw error;

    inquiryForm.reset();
    setFeedback(inquiryFeedback, "Thank you. Your inquiry has been sent to Dev Estate.", "success");
  } catch (error) {
    setFeedback(inquiryFeedback, `We couldn't save your inquiry: ${describeInquiryError(error)} Please call +91 93740 93975 instead.`, "error");
  } finally {
    button.disabled = false;
    button.innerHTML = 'Send inquiry <span aria-hidden="true">⟶</span>';
  }
});

document.querySelector("#admin-login").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabaseClient) return;

  const form = event.currentTarget;
  const formData = new FormData(form);
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const { error } = await supabaseClient.auth.signInWithPassword({
      email: String(formData.get("email")).trim(),
      password: String(formData.get("password")),
    });
    if (error) throw error;
    await authorizeAdmin();
  } catch (error) {
    setFeedback(adminFeedback, `Sign-in failed: ${describeError(error)}`, "error");
  } finally {
    button.disabled = false;
  }
});

document.querySelector("#project-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity() || !supabaseClient) return;
  const data = new FormData(form);
  await saveAdminRecord(form, "projects", {
    id: String(data.get("id") || "") || null,
    title: String(data.get("title")).trim(),
    location: String(data.get("location") || "").trim(),
    image_url: String(data.get("image_url") || "").trim() || null,
    description: String(data.get("description") || "").trim(),
    visibility: String(data.get("visibility")),
    status: String(data.get("status")),
  }, String(data.get("id") || "") ? "Project updated." : "Project saved.");
});

document.querySelector("#property-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity() || !supabaseClient) return;
  const data = new FormData(form);
  const numberOrNull = (value) => value === "" ? null : Number(value);
  await saveAdminRecord(form, "properties", {
    id: String(data.get("id") || "") || null,
    project_id: String(data.get("project_id") || "") || null,
    title: String(data.get("title")).trim(),
    property_type: String(data.get("property_type") || "Commercial").trim(),
    transaction_type: String(data.get("transaction_type") || "Sale"),
    price: numberOrNull(String(data.get("price") || "")),
    area_sqft: numberOrNull(String(data.get("area_sqft") || "")),
    bedrooms: numberOrNull(String(data.get("bedrooms") || "")),
    bathrooms: numberOrNull(String(data.get("bathrooms") || "")),
    parking: String(data.get("parking") || "").trim(),
    location: String(data.get("location") || "").trim(),
    address: String(data.get("address") || "").trim(),
    description: String(data.get("description") || "").trim(),
    image_url: String(data.get("image_url") || "").trim() || null,
    visibility: String(data.get("visibility")),
    status: String(data.get("status")),
  }, String(data.get("id") || "") ? "Property updated." : "Property saved.");
});

document.querySelector("#admin-logout").addEventListener("click", async () => {
  const { error } = await supabaseClient.auth.signOut();
  if (error) {
    setFeedback(adminFeedback, `Could not sign out: ${describeError(error)}`, "error");
    return;
  }
  showLogin("You are signed out.");
});

for (const list of [projectsList, propertiesList, inquiriesList]) {
  list.addEventListener("click", async (event) => {
    const editButton = event.target.closest("[data-edit-resource]");
    if (editButton) {
      startEditing(editButton.dataset.editResource, editButton.dataset.recordId);
      return;
    }

    const button = event.target.closest("[data-delete-resource]");
    if (button) await deleteAdminRecord(button);
  });
}

for (const form of [document.querySelector("#project-form"), document.querySelector("#property-form")]) {
  form.querySelector("[data-cancel-edit]").addEventListener("click", () => {
    resetAdminForm(form, form.id === "project-form" ? "Save project" : "Save property");
  });
}

inquiriesList.addEventListener("change", async (event) => {
  const statusSelect = event.target.closest("[data-inquiry-status]");
  if (!statusSelect) return;

  statusSelect.disabled = true;
  try {
    const { error } = await supabaseClient
      .from("dev_estate_inquiries")
      .update({ status: statusSelect.value })
      .eq("id", statusSelect.dataset.inquiryStatus);
    if (error) throw error;
    setFeedback(adminFeedback, "Inquiry status updated.", "success");
  } catch (error) {
    setFeedback(adminFeedback, `Could not update inquiry status: ${describeError(error)}`, "error");
    await loadAdminRecords();
  } finally {
    statusSelect.disabled = false;
  }
});

window.addEventListener("hashchange", syncAdminRoute);

if (supabaseClient) {
  supabaseClient.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT" && isAdminRoute()) {
      showLogin("You are signed out.");
    }
  });
  loadPublicListings().catch((error) => {
    setLiveContentError(`Additional listings could not be loaded: ${describeError(error)}`);
  });
} else {
  const submitButton = inquiryForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  setFeedback(inquiryFeedback, "Inquiry storage is not configured. Please call Dev Estate at +91 93740 93975.", "error");
}

syncAdminRoute();
