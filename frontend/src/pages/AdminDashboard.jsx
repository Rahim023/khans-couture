import {Newsletters,ResetPanel} from "../dashboard/Operations";
import Register from "../studio/Register";
import {useDesk,Trend} from "../studio/DeskActivity";
import { SiteImage } from "../media/Media";
import WebsiteMedia from "../media/WebsiteMedia";
import Reviews from "../reviews/Reviews";
import { Star as ReviewIcon } from "lucide-react";
import OrderDesk from "../studio/OrderDesk";
import PopupModal from "../components/PopupModal";
import Studio from "../studio/Studio";
import {Provider,Settings,Details,Visibility,Profit} from "../intake/Settings";
import SaleDesk from "../pos/SaleDesk";
import { emptySale } from "../pos/sale.mjs";
import {Settings2, ReceiptText, Inbox} from "lucide-react";
import Bulk from "../intake/Bulk";
import JsonImport from "../intake/JsonImport";
import ProductFilters, {filterProducts} from "../intake/ProductFilters";
import BulkProductEdit from "../intake/BulkProductEdit";
import { Single } from "../intake/Editor";
import { CloudUpload } from "lucide-react";
import InventoryPanel from "../components/InventoryPanel";
import { collections } from "../storefront/brand";
import { AnnouncementEditor } from "../storefront/Announcement";
import { Megaphone } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  Menu,
  ChevronRight,
  Archive,
} from "lucide-react";
import "./admin.css";
import { useNavigate, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  LayoutDashboard,
  Package,
  ShoppingBag,
  Scissors,
  Users,
  FileSpreadsheet,
  RefreshCw,
  LogOut,
  Search,
  Plus,
  Pencil,
  Trash2,
  Download,
  X,
  CheckCircle2,
  AlertTriangle,
  Store,
  Clock3,
  TrendingUp,
  UserCircle,
  Phone,
  Mail,
  MapPin,
  Ruler,
  CalendarDays,
  Image as ImageIcon,
  Eye,
} from "lucide-react";
import { API_BASE_URL } from "../services/api";

const API = API_BASE_URL;
const BACKEND_ORIGIN = API.replace(/\/api\/?$/, "");
const resolveUploadUrl = (url) => {
  if (!url) return "";
  if (typeof url !== "string")
    return resolveUploadUrl(url.url || url.secure_url);
  if (url.startsWith("/kc/")) return url;
  if (/^https?:\/\//i.test(url) || /^data:/i.test(url)) return url;
  return `${BACKEND_ORIGIN}${url.startsWith("/") ? url : `/${url}`}`;
};
const money = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;
const inputClass =
  "w-full rounded-xl border border-[#d9d0c2] bg-white px-4 py-3 text-sm outline-none transition placeholder:text-[#aaa08f] focus:border-[#a88555] focus:ring-4 focus:ring-[#c9a566]/10";

function Modal({ modal, onClose, onConfirm, confirming }) {
  if (!modal) return null;
  return (
    <motion.div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#180f0d]/60 p-4 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-[24px] bg-white p-6 shadow-2xl"
        initial={{ opacity: 0, y: 24, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 18, scale: 0.96 }}
        transition={{ type: "spring", stiffness: 320, damping: 26 }}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#f7eddf] text-[#9b743e]">
          {modal.type === "danger" ? (
            <AlertTriangle size={24} />
          ) : (
            <CheckCircle2 size={24} />
          )}
        </div>
        <h2 className="mt-5 text-center font-serifFancy text-2xl font-bold text-brand-navy">
          {modal.title}
        </h2>
        <p className="mt-2 text-center text-sm leading-6 text-[#746a61]">
          {modal.message}
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            onClick={onClose}
            className="rounded-xl border border-[#d9d0c2] px-4 py-3 text-sm font-bold text-[#51483f] transition hover:bg-[#f7f4ef]"
          >
            Cancel
          </button>
          <button
            disabled={confirming}
            onClick={onConfirm}
            className={`rounded-xl px-4 py-3 text-sm font-bold text-white shadow-lg transition ${modal.type === "danger" ? "bg-[#8d3030] hover:bg-[#702424]" : "bg-brand-navy hover:bg-[#5b0c0c]"}`}
          >
            {modal.confirmLabel || "Confirm"}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

const BusinessDashboard = React.lazy(() => import("../dashboard/Dashboard"));
const Business = React.lazy(() => import("../business/Business"));
export default function AdminDashboard() {
  const [jump,setJump]=useState(null);
  const navigate = useNavigate();
  const [sale, setSale] = useState(emptySale);
  const [inventoryMode, setInventoryMode] = useState("");
  const { pathname, search: query } = useLocation();
  const [menu, expand] = useState(false);
  const [selected, inspect] = useState(null);
  const [working, lock] = useState(false);
  const [confirming, confirmBusy] = useState(false);
  const [status, filterStatus] = useState("");
  const section =
    pathname === "/admin/orders"
      ? "orders"
      : pathname === "/admin/custom-orders"
        ? "orders"
        : (new URLSearchParams(query).get("tab")==="custom" ? "orders" : new URLSearchParams(query).get("tab"));
  const tab = [
    "products",
    "upload","json-import","settings","business","reviews","newsletter","reset",
    "inventory", "pos", "sales","invoices",
    "users",
    "enquiries",
    "orders",
    "media", "announcement",
    "excel",
  ].includes(section)
    ? section
    : "overview";
  const setTab = (name, target=null) => {
    if(name==="custom")name="orders";
    setJump(target ? {tab:name,...target} : null);
    if(name==="products")setShowArchive(false);
    if(name==="products" && target?.create)setEditingProduct(null);
    expand(false);
    setSearch("");
    filterStatus("");
    navigate(
      name === "overview"
        ? "/admin"
        : name === "orders"
          ? "/admin/orders"
          : "/admin?tab=" + name,
    );
  };
  useEffect(() => {
    expand(false);
    inspect(null);
    setSelectedCustomOrder(null);
    setSearch(tab==="orders" && jump?.tab===tab ? jump.number || "" : "");
    filterStatus("");
    if(jump?.tab!==tab)setJump(null);
  }, [tab]);
  useEffect(() => {
    function escape(e) {
      if (e.key === "Escape") {
        expand(false);
        inspect(null);
        setSelectedCustomOrder(null);
        setModal(null);
      }
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  useEffect(() => () => window.clearTimeout(window.__adminToastTimer), []);

  const [overview, setOverview] = useState({});
  const [showArchive, setShowArchive] = useState(false);
  const [products, setProducts] = useState([]);
  const [productFilters,setProductFilters]=useState({});
  const [selectedProducts,setSelectedProducts]=useState(new Set());
  const [bulkTargets,setBulkTargets]=useState(null);
  useEffect(()=>{
    if(tab!=="products"){setSelectedProducts(new Set());setProductFilters({});setBulkTargets(null);}
  },[tab]);
  useEffect(()=>{
    setSelectedProducts(previous=>new Set([...previous].filter(id=>products.some(p=>String(p._id)===id&&!p.isDemo&&p.status!=="archived"))));
  },[products]);
  const [orders, setOrders] = useState([]);
  const [customOrders, setCustomOrders] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);
  const [modal, setModal] = useState(null);
  const [search, setSearch] = useState("");
  const [productForm, setProductForm] = useState({
    title: "",
    category: "",
    price: "",
    stock: "",
    img: "",
    description: "",
    section: "discover",
    collections: [],
    status: "draft",
  });
  const [editingProduct, setEditingProduct] = useState(null);
  const [productImageFile, setProductImageFile] = useState(null);
  const [productImagePreview, setProductImagePreview] = useState("");
  const [exportDataType, setExportDataType] = useState("customers");
  const [exportSheetName, setExportSheetName] = useState("Customers");
  const [workbook, setWorkbook] = useState(null);
  const [selectedCustomOrder, setSelectedCustomOrder] = useState(null);

  const token = localStorage.getItem("token");
  const user = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
      return {};
    }
  }, []);

  const [blocked,block]=useState("");
  const showToast = (message, type = "success") => {
    if(type==="error"){block(message);return;}
    setToast({ message, type });
    window.clearTimeout(window.__adminToastTimer);
    window.__adminToastTimer = window.setTimeout(() => setToast(null), 3200);
  };

  const authFetch = async (path, options = {}) => {
    const headers = {
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`,
    };
    const response = await fetch(`${API}/admin${path}`, {
      ...options,
      headers,
    });
    if (response.status === 403) {
      navigate("/account", { replace: true });
      throw Object.assign(Error("Administrator access required."),{status:403});
    }
    if (response.status === 401) {
      localStorage.removeItem("token");
      window.dispatchEvent(new Event("kc-session"));
      localStorage.removeItem("user");
      navigate("/login", { replace: true });
      throw Object.assign(Error("Your admin session has expired."),{status:401});
    }
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw Object.assign(new Error(body.message || "Request failed"),{status:response.status});
    }
    if(options.method && options.method!=="GET")window.dispatchEvent(new Event("kc-refresh-feed"));
    return response;
  };

  const businessOnly=tab==="business"||tab==="media";
  const loadAll = async () => {
    if (!token) {
      navigate("/login", { replace: true });
      return;
    }
    setError("");
    if(businessOnly){setLoading(false);return}
    setLoading(true);
    try {
      const get=path=>authFetch(path).then(r=>r.json());
      const [settings,summary,productData,orderData,customData,userData]=await Promise.all([
        get("/inventory"),get("/overview"),get("/products"),get("/orders"),get("/custom-orders"),get("/users")
      ]);
      setInventoryMode(settings.mode);
      setOverview(summary);
      setProducts(productData);
      setOrders(orderData);
      setCustomOrders(customData);
      setUsers(userData);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [businessOnly]);

  const refreshCatalogue = () => {
    authFetch("/products").then(r=>r.json()).then(setProducts)
      .catch(()=>showToast("Refresh to see new products","error"));
    authFetch("/overview").then(r=>r.json()).then(setOverview).catch(()=>{});
  };
  const canStock = ["setup","postgres"].includes(inventoryMode);
  const saveProduct = async (event) => {
    event.preventDefault();
    if (working) return;
    lock(true);
    try {
      if (!editingProduct && !productImageFile) {
        showToast("Please upload a product photo", "error");
        return;
      }
      if (!productForm.collections.length)
        throw Error("Select at least one collection");
      const formData = new FormData();
      if(productForm.online===false&&productForm.showroom===false)throw Error("Choose a sales channel.");
      formData.append("attributes",JSON.stringify(productForm));
      Object.entries({
        ...productForm,
        price: Number(productForm.price),
        stock: Number(productForm.stock || 0),
      }).forEach(([key, value]) => {
        if (key === "collections")
          value.forEach((c) => formData.append("collections", c));
        else if (
          ["title","description","price","stock","section","status","cost"].includes(key) && !(key==="cost"&&value==="") &&
          !(key === "stock" && inventoryMode === "postgres")
        )
          formData.append(key, value);
      });
      if (productImageFile) formData.append("image", productImageFile);
      await authFetch(
        editingProduct ? `/products/${editingProduct}` : "/products",
        {
          method: editingProduct ? "PUT" : "POST",
          body: formData,
        },
      );
      showToast(
        editingProduct
          ? "Product updated successfully"
          : "Product created successfully",
      );
      resetProductEditor();
      await loadAll();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      lock(false);
    }
  };

  const editProduct = (product) => {
    setEditingProduct(product._id);
    setProductForm({
      title: product.title || "",
      category: product.category==="Garment"?"":product.category||"",
      cost:product.cost??"",fabric:product.fabric?.top||"",bottom:product.fabric?.bottom||"",dupatta:product.fabric?.dupatta||"",
      hasEmbroidery:product.embroidery?.enabled??!!product.embroidery?.type,embroidery:product.embroidery?.type||"",techniques:product.embroidery?.techniques||[],
      online:product.salesChannels?.online!==false,showroom:product.salesChannels?.showroom!==false,threshold:product.lowStockThreshold??"",
      price: product.price ?? "",
      stock: product.stock ?? "",
      collections: product.collections || [],
      sellingUnit: product.sellingUnit, unstitchedType: product.unstitchedType,
      status: product.status || "published",
      img: product.img || "",
      description: product.description || "",
      section: product.section || "discover",
    });
    setProductImageFile(null);
    setProductImagePreview(product.img || "");
    setTab("products");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  function resetProductEditor() {
      setProductForm({
        title: "",
        category: "",
        price: "",
        stock: "",
        img: "",
        description: "",
        section: "discover",
        collections: [],
        status: "draft",
      });
      setEditingProduct(null);
      setProductImageFile(null);
      setProductImagePreview("");
  }

  const restoreProduct = (product) =>
    setModal({
      title: "Restore as draft?",
      message: `“${product.title}” will return to Products with its stock and history intact. Publish it after reviewing its price and availability.`,
      confirmLabel: "Restore as draft",
      action: async () => {
        await authFetch(`/products/${encodeURIComponent(product._id)}/restore`, { method: "POST" });
        setProducts(list => list.map(p => p._id === product._id ? {...p, status:"draft"} : p));
        showToast("Restored to Products as a draft");
        await loadAll();
      },
    });

  const deleteProduct = (product) =>
    setModal({
      type: "danger",
      title: "Archive product?",
      message: `"${product.title}" will be hidden from the shop. Inventory and history will be retained.`,
      confirmLabel: "Archive product",
      action: async () => {
        await authFetch(`/products/${encodeURIComponent(product._id)}`, { method: "DELETE" });
        if (editingProduct === product._id) resetProductEditor();
        setProducts(list => list.map(p => p._id === product._id ? {...p, status:"archived"} : p));
        showToast("Product archived");
        loadAll();
      },
    });

  const exportExcel = async () => {
    try {
      const form = new FormData();
      form.append("dataType", exportDataType);
      if (exportDataType !== "all") {
        form.append(
          "sheetName",
          exportSheetName.trim() ||
            (exportDataType === "customers" ? "Customers" : "Orders"),
        );
      }
      if (workbook) form.append("workbook", workbook);
      const response = await authFetch("/orders/export-excel", {
        method: "POST",
        body: form,
      });
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `Khan-Couture-${exportDataType}-${Date.now()}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
      setWorkbook(null);
      showToast("Workbook exported successfully");
      loadAll();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  useEffect(
    () => () => {
      if (productImagePreview.startsWith("blob:"))
        URL.revokeObjectURL(productImagePreview);
    },
    [productImagePreview],
  );
  const logout = () => {
    setModal({
      type: "danger",
      title: "Sign out?",
      message: `You are signed in as ${user?.email || "an administrator"}. You will need to log in again to return to this panel.`,
      confirmLabel: "Sign out",
      action: () => {
        localStorage.removeItem("token");
        window.dispatchEvent(new Event("kc-session"));
        localStorage.removeItem("user");
        navigate("/login", { replace: true });
      },
    });
  };

  const feed=useDesk(authFetch,user,tab,inventoryMode==="postgres");
  const nav = [
    ["overview", "Overview", LayoutDashboard],
    ["pos", "New sale", ReceiptText],
    ["sales", "Sales", ReceiptText],
    ["invoices","Invoices",FileSpreadsheet],
    ["enquiries", "Enquiries", Inbox],
    ["orders", "Orders", ShoppingBag],
    ["products", "Products", Package],
    ["upload", "Bulk upload", CloudUpload],
    ["json-import", "JSON import", FileSpreadsheet],
    ["inventory", "Inventory", Store],
    ["users", "Customers", Users],
    ["reviews","Reviews",ReviewIcon],
    ["newsletter","Newsletter",Megaphone],
    ["settings","Product settings",Settings2],
    ["business","Business settings",Settings2],
    ["media", "Website media", ImageIcon],
    ["announcement", "Announcement", Megaphone],
    ["excel", "Excel export", FileSpreadsheet],
    ["reset","Test data reset",Settings2],
  ];
  const dashboard=tab==="overview" && inventoryMode==="postgres";
  const current = nav.find(([k]) => k === tab);
  const match = (...values) =>
    values.join(" ").toLowerCase().includes(search.trim().toLowerCase());
  const archivedCount = products.filter(p => p.status === "archived").length;
  const filteredProducts = filterProducts(products,productFilters,search,showArchive);
  const selectable = filteredProducts.filter(p=>!p.isDemo&&p.status!=="archived");
  function toggleProduct(id) {
    id=String(id);setSelectedProducts(previous=>{const next=new Set(previous); if(next.has(id))next.delete(id);else next.add(id);return next;});
  }
  function toggleMatching() {
    setSelectedProducts(previous=>{
      const next=new Set(previous), all=selectable.every(p=>next.has(String(p._id)));
      for(const p of selectable){if(all)next.delete(String(p._id));else next.add(String(p._id));}return next;
    });
  }
  function openBulkEditor(){
    const selected=products.filter(p=>selectedProducts.has(String(p._id))&&!p.isDemo&&p.status!=="archived");
    if(selected.length)setBulkTargets(selected);
  }
  const filteredUsers = users.filter((u) =>
    match(u.username, u.phone, u.email, u.customerId,u.adminId),
  );
  const filteredCustom = customOrders.filter((o) =>
    match(o.orderId, o.fullName, o.email, o.phone, o.outfitType),
  );
  const removeCustom = (order) =>
    setModal({
      type: "danger",
      title: "Delete custom order?",
      message:
        "This permanently removes the request from " + order.fullName + ".",
      confirmLabel: "Delete",
      action: async () => {
        const result = await fetch(
          API + "/custom-orders/" + encodeURIComponent(order._id),
          { method: "DELETE", headers: { Authorization: "Bearer " + token } },
        );
        if (!result.ok) throw Error("Could not delete this request.");
        showToast("Custom order deleted");
        await loadAll();
      },
    });
  const confirmModal = async () => {
    if (confirming) return;
    confirmBusy(true);
    try {
      await modal?.action?.();
      setModal(null);
    } catch (err) {
      showToast(err.message, "error");
      setModal(null);
    } finally {
      confirmBusy(false);
    }
  };

  return (
    <Provider><PopupModal isOpen={!!blocked} title="Action needs attention" message={blocked} tone="warning" closeModal={()=>block("")}/><div className="kc-office">
      <aside className="ko-side">
        <div className="ko-brand">
          <button onClick={() => navigate("/")}>
            <SiteImage slot="mark" src="/kc/monogram.png" alt="" />
            KHAN’S COUTURE
          </button>
          <button
            className="ko-mobile"
            aria-label="Toggle navigation"
            aria-expanded={menu}
            onClick={() => expand(!menu)}
          >
            {!menu&&Object.values(feed.counts).some(Boolean)&&<span className="kc-count">{Object.values(feed.counts).reduce((a,b)=>a+b,0)}</span>}
            {menu ? <X /> : <Menu />}
          </button>
        </div>
        <nav aria-label="Administration" className={menu ? "ko-open" : ""}>
          {nav.map(([key, label, Icon], i) => (
            <React.Fragment key={key}>
              {[0, 6, 11].includes(i) && (
                <small>
                  {i === 0 ? "Business" : i === 6 ? "Management" : "Tools"}
                </small>
              )}
              <button
                aria-current={tab === key ? "page" : undefined}
                onClick={() => setTab(key)}
              >
                <Icon size={18} />
                {label}
                {feed.counts[key] > 0 ? (
                  <b aria-label={feed.counts[key]+" unread updates"}>{feed.counts[key]}</b>
                ) : null}
              </button>
            </React.Fragment>
          ))}
          <button className="ko-shop" onClick={() => navigate("/")}>
            <ArrowUpRight size={18} />
            View storefront
          </button>
        </nav>
        <div className="ko-identity">
          <span>{(user?.email || "A")[0].toUpperCase()}</span>
          <div>
            {users.find(u=>u.email===user.email)?.adminId||user.adminId||"Administrator"}<small>{user?.email}</small>
          </div>
          <button onClick={logout} aria-label="Sign out" title="Sign out">
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <main className={dashboard?"ko-main kd-main":"ko-main"}>
        {!dashboard && <header className="ko-head">
          <div>
            <small>Khan’s Couture　 /　 Admin</small>
            <h1>{current[1]}</h1>
          </div>
          <div>
            {!businessOnly && <button
              aria-label="Refresh"
              title="Refresh"
              onClick={loadAll}
              disabled={loading}
            >
              <RefreshCw className={loading ? "animate-spin" : ""} size={17} />
            </button>}
            <button
              className="ko-mobile"
              onClick={logout}
              aria-label="Sign out"
            >
              <LogOut size={17} />
            </button>
            <button className="ko-desktop" onClick={() => navigate("/")}>
              View store <ArrowUpRight size={16} />
            </button>
          </div>
        </header>}
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: -12, x: 12 }}
              animate={{ opacity: 1, y: 0, x: 0 }}
              exit={{ opacity: 0, y: -8 }}
              role="status"
              className={`fixed right-4 top-4 z-[110] flex max-w-sm items-center gap-3 rounded-2xl border px-4 py-3 text-sm shadow-2xl ${toast.type === "error" ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-white text-emerald-800"}`}
            >
              {toast.type === "error" ? (
                <AlertTriangle size={18} />
              ) : (
                <CheckCircle2 size={18} />
              )}
              <span className="font-semibold">{toast.message}</span>
              <button
                aria-label="Dismiss"
                onClick={() => setToast(null)}
                className="ml-2 opacity-60"
              >
                <X size={16} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {error && (
          <div className="mb-5 flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
            <AlertTriangle size={18} />
            {error}
          </div>
        )}
        {error ? (
          <button className="ko-retry" onClick={loadAll}>
            Retry loading dashboard
          </button>
        ) : loading ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((item) => (
              <div
                key={item}
                className="h-32 animate-pulse rounded-2xl bg-white"
              />
            ))}
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              className={"ko-view ko-" + tab}
              key={tab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24 }}
            >
              {!["sales","invoices","orders"].includes(tab)&&<Trend feed={feed} tab={tab}/>}
              {dashboard && <React.Suspense fallback={<p>Opening dashboard…</p>}>
                <BusinessDashboard request={authFetch} go={setTab} user={user} logout={logout} people={users.filter(u=>u.role!=="admin")} orders={orders}/>
              </React.Suspense>}
              {tab === "overview" && !dashboard && (
                <Overview
                  inspect={inspect}
                  overview={overview}
                  orders={orders}
                  setTab={setTab}
                />
              )}
              {tab==="business" && <Business request={authFetch}/>}
              {tab === "media" && <WebsiteMedia />}
              {tab === "announcement" && <AnnouncementEditor />}
              {(tab==="sales"||tab==="invoices") && <Register sales={tab==="sales"} go={setTab} initial={jump} request={authFetch} onStockChange={refreshCatalogue} />}
              {tab === "pos" && (
                <SaleDesk request={authFetch} sale={sale} setSale={setSale} products={products} users={users}
                  mode={inventoryMode} reload={async () => {
                    const data = await authFetch("/products", {cache:"no-store"}).then(r => r.json());
                    setProducts(data);
                    return data;
                  }} />
              )}
              {tab === "inventory" && (
                <InventoryPanel initialProduct={jump?.product}
                  products={products} editProduct={editProduct} archive={deleteProduct}
                  mode={inventoryMode}
                  onChange={() =>
                    authFetch("/products")
                      .then((r) => r.json())
                      .then(setProducts)
                      .catch(() =>
                        showToast("Reload products to refresh stock", "error"),
                      )
                  }
                />
              )}
              {tab==="settings"&&<Settings/>}
              {tab === "upload" && (canStock ?
                <Bulk owner={user?._id || user?.id || user?.email} exit={()=>setTab("products")} refresh={refreshCatalogue} />
                : <p>Enable setup or postgres inventory before bulk upload.</p>)}
              {tab === "json-import" && (canStock ? <JsonImport refresh={refreshCatalogue} /> : <p>Enable setup or postgres inventory before importing products.</p>)}
              {tab === "products" && (
                <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
                  {!editingProduct && canStock ? <Single refresh={refreshCatalogue}/> : <motion.form
                    onSubmit={saveProduct}
                    aria-busy={working}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="h-fit rounded-[22px] border border-[#dfd5c4] bg-white p-5 shadow-[0_14px_40px_rgba(71,7,7,.05)] sm:p-6"
                  >
                    <div className="mb-5 flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f4ecdf] text-[#8e6938]">
                        {editingProduct ? (
                          <Pencil size={18} />
                        ) : (
                          <Plus size={18} />
                        )}
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-[#a18457]">
                          {editingProduct ? "Editing" : "Catalogue"}
                        </p>
                        <h2 className="font-serifFancy text-xl font-bold">
                          {editingProduct ? "Update product" : "Add product"}
                        </h2>
                      </div>
                    </div>
                    <div className="space-y-3">
                      <input
                        required
                        aria-label="Product name"
                        placeholder="Product name"
                        value={productForm.title}
                        onChange={(e) =>
                          setProductForm({
                            ...productForm,
                            title: e.target.value,
                          })
                        }
                        className={inputClass}
                      />
                      <div className="bi"><Details r={productForm} update={v=>setProductForm({...productForm,...v})}/>
                      {canStock&&<><label>{productForm.sellingUnit==="metre" ? "Cost per metre (₹)" : "Cost (₹)"}<input type="number" min="0" step=".01" value={productForm.cost??""} onChange={e=>setProductForm({...productForm,cost:e.target.value})}/></label><Profit price={productForm.price} cost={productForm.cost} set={price=>setProductForm({...productForm,price})}/></>}</div>
                      <div>
                        <label className="mb-2 block text-[10px] font-bold uppercase tracking-widest text-[#92703d]">
                          Product photo
                        </label>
                        <label className="flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-[#d9cdb9] bg-[#faf7f1] text-[#746a61] transition hover:border-[#92703d]">
                          {productImagePreview ? (
                            <img
                              src={productImagePreview}
                              alt="Product preview"
                              className="h-48 w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-32 flex-col items-center justify-center">
                              <ImageIcon size={24} />
                              <span className="mt-2 text-xs font-bold">
                                Upload product photo
                              </span>
                            </div>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(event) => {
                              const file = event.target.files?.[0];
                              if (!file) return;
                              setProductImageFile(file);
                              setProductImagePreview(URL.createObjectURL(file));
                            }}
                          />
                        </label>
                        {productImageFile && (
                          <button
                            type="button"
                            onClick={() => {
                              setProductImageFile(null);
                              setProductImagePreview(
                                editingProduct ? productForm.img : "",
                              );
                            }}
                            className="mt-2 text-xs font-bold text-red-600"
                          >
                            Remove selected photo
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <input
                          type="number"
                          min="0"
                          required
                          step="0.01"
                          aria-label={productForm.sellingUnit==="metre" ? "Price per metre in INR" : "Price in INR"}
                          placeholder={productForm.sellingUnit==="metre" ? "Price per metre in INR" : "Price in INR"}
                          value={productForm.price}
                          onChange={(e) =>
                            setProductForm({
                              ...productForm,
                              price: e.target.value,
                            })
                          }
                          className={inputClass}
                        />
                        {inventoryMode === "postgres" ? (
                          <span className="text-sm">
                            Stock managed in Inventory
                          </span>
                        ) : (
                          <input
                            type="number"
                            min="0"
                            aria-label="Stock"
                            placeholder="Stock"
                            value={productForm.stock}
                            onChange={(e) =>
                              setProductForm({
                                ...productForm,
                                stock: e.target.value,
                              })
                            }
                            className={inputClass}
                          />
                        )}
                      </div>
                      <fieldset className="grid gap-1 text-sm">
                        <legend className="mb-1 font-bold">Collections</legend>
                        {collections.map(([name, path]) => {
                          const code = path.slice(1);
                          const checked =
                            productForm.collections.includes(code);
                          return (
                            <label key={code}>
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={code==="unstitched" && productForm.sellingUnit==="metre"}
                                onChange={() =>
                                  setProductForm({
                                    ...productForm,
                                    collections: checked
                                      ? productForm.collections.filter(
                                          (c) => c !== code,
                                        )
                                      : [...productForm.collections, code],
                                  })
                                }
                              />{" "}
                              {name}
                            </label>
                          );
                        })}
                      </fieldset>
                      <div className="bi"><Visibility value={productForm.status} set={status=>setProductForm({...productForm,status})}/></div>
                      <textarea
                        aria-label="Description"
                        placeholder="Description"
                        value={productForm.description}
                        onChange={(e) =>
                          setProductForm({
                            ...productForm,
                            description: e.target.value,
                          })
                        }
                        className={`${inputClass} min-h-24 resize-none`}
                      />
                      <button
                        disabled={working}
                        className="w-full rounded-xl bg-brand-navy py-3.5 text-sm font-bold text-white shadow-lg shadow-[#470707]/10 transition hover:-translate-y-0.5 hover:bg-[#5b0c0c]"
                      >
                        {editingProduct ? "Save changes" : "Create product"}
                      </button>
                      {editingProduct && (
                        <button
                          type="button"
                          onClick={resetProductEditor}
                          className="w-full rounded-xl border border-[#d9d0c2] py-3 text-sm font-bold"
                        >
                          Cancel editing
                        </button>
                      )}
                    </div>
                  </motion.form>}
                  <section className="min-w-0 rounded-[22px] border border-[#dfd5c4] bg-white shadow-[0_14px_40px_rgba(71,7,7,.05)]">
                    {canStock && <div className="flex flex-wrap gap-2 p-4"><button className="bi-btn" onClick={()=>setTab("upload")}><CloudUpload size={18}/> Bulk upload</button><button className="bi-btn" onClick={()=>setTab("json-import")}><FileSpreadsheet size={18}/> JSON import</button></div>}
                    <div className="flex flex-wrap gap-2 px-5 pt-5" role="group" aria-label="Product lists">
                      {[false,true].map(archived => (
                        <button key={String(archived)} type="button"
                          aria-pressed={showArchive === archived}
                          onClick={() => {setShowArchive(archived);setProductFilters({});setSelectedProducts(new Set());}}
                          className={`rounded-xl border px-4 py-2 text-sm font-bold ${showArchive === archived ? "border-[#551927] bg-[#551927] text-white" : "border-[#dfd5c4] bg-white text-[#551927]"}`}>
                          {archived ? `Archived · ${archivedCount}` : `Products · ${products.length - archivedCount}`}
                        </button>
                      ))}
                    </div>
                    {showArchive && <p className="px-5 pt-3 text-sm text-stone-600">Archived products are hidden from the shop and POS. Restore as a draft to review before publishing.</p>}
                    <ProductFilters products={products} filtered={filteredProducts} query={search} setQuery={setSearch} filters={productFilters} setFilters={setProductFilters} archived={showArchive} selected={selectedProducts}
                      onToggleMatching={toggleMatching} onSelectAll={()=>setSelectedProducts(new Set(products.filter(p=>!p.isDemo&&p.status!=="archived").map(p=>String(p._id))))}
                      onClear={()=>setSelectedProducts(new Set())} onEdit={openBulkEditor}/>
                    <ProductTable products={filteredProducts} restoreProduct={restoreProduct} editProduct={editProduct} deleteProduct={deleteProduct}
                      selected={selectedProducts} toggle={toggleProduct} toggleMatching={toggleMatching} selectable={!showArchive}/>
                    {bulkTargets&&<BulkProductEdit products={bulkTargets} inventoryMode={inventoryMode} request={authFetch} onClose={()=>setBulkTargets(null)}
                      onDone={results=>{setSelectedProducts(new Set(results.filter(r=>!r.ok).map(r=>String(r.id))));refreshCatalogue();}}/>}
                  </section>
                </div>
              )}
              {tab==="newsletter" && <Newsletters/>}
              {tab==="reset" && <ResetPanel/>}
              {tab==="reviews" && <Reviews admin/>}
              {(tab==="orders" || tab==="enquiries") && <OrderDesk key={tab} enquiries={tab==="enquiries"} onOrders={setOrders} request={authFetch} initial={jump} postgres={inventoryMode==="postgres"} go={setTab} onSaved={refreshCatalogue}/>}
              {tab === "orders" && customOrders.length>0 && (
                <section>
                  <details className="kc-earlier"><summary>Legacy tailoring records (before unified orders)</summary>
                  <TableToolbar
                    value={search}
                    onChange={setSearch}
                    placeholder="Name, phone or order ID"
                    count={filteredCustom.length}
                  />
                  <div className="ko-custom-list">
                    {filteredCustom.map((order) => (
                      <CustomCard
                        key={order._id}
                        order={order}
                        authFetch={authFetch}
                        refresh={loadAll}
                        showToast={showToast}
                        remove={removeCustom}
                        openDetails={setSelectedCustomOrder}
                      />
                    ))}
                    {!filteredCustom.length && (
                      <p>No matching custom orders.</p>
                    )}
                  </div>
                  </details>
                </section>
              )}
              {tab === "users" && (
                <section className="overflow-hidden rounded-[22px] border border-[#dfd5c4] bg-white shadow-[0_14px_40px_rgba(71,7,7,.05)]">
                  <Studio initial={jump} page="users" request={authFetch} go={setTab} />
                  <details className="kc-earlier"><summary>Website accounts and roles</summary>
                  <TableToolbar
                    value={search}
                    onChange={setSearch}
                    placeholder="Search customers"
                    count={filteredUsers.length}
                  />
                  <UserTable
                    users={filteredUsers}
                    updateRole={(id, role) =>
                      setModal({
                        type: "danger",
                        title: "Change account role?",
                        message:
                          "Set " +
                          users.find((u) => u._id === id)?.email +
                          " to " +
                          role +
                          "?",
                        confirmLabel: "Change role",
                        action: async () => {
                          await authFetch(`/users/${id}/role`, {
                            method: "PUT",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ role }),
                          });
                          showToast("Customer role updated");
                          loadAll();
                        },
                      })
                    }
                  />
                  </details>
                </section>
              )}
              {tab === "excel" && (
                <ExcelPanel
                  exportDataType={exportDataType}
                  setExportDataType={setExportDataType}
                  exportSheetName={exportSheetName}
                  setExportSheetName={setExportSheetName}
                  workbook={workbook}
                  setWorkbook={setWorkbook}
                  exportExcel={exportExcel}
                />
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </main>
      {selected && <OrderInfo order={selected} close={() => inspect(null)} />}
      <AnimatePresence>
        <Modal
          confirming={confirming}
          modal={modal}
          onClose={() => setModal(null)}
          onConfirm={confirmModal}
        />
      </AnimatePresence>
      <AnimatePresence>
        {selectedCustomOrder && (
          <CustomOrderDetailsModal
            order={selectedCustomOrder}
            onClose={() => setSelectedCustomOrder(null)}
            updateStatus={async (status) => {
              try {
                await authFetch(`/custom-orders/${selectedCustomOrder._id}`, {
                  method: "PUT",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ status }),
                });
                showToast("Custom order updated");
                await loadAll();
                setSelectedCustomOrder((current) =>
                  current ? { ...current, status } : current,
                );
              } catch (err) {
                showToast(err.message, "error");
              }
            }}
          />
        )}
      </AnimatePresence>
    </div></Provider>
  );
}

function Overview({ overview, orders, setTab, inspect }) {
  const cards = [
    ["Order value", money(overview.revenue), TrendingUp, "orders"],
    ["Total orders", overview.orders, ShoppingBag, "orders"],
    ["Pending enquiries", overview.pendingOrders, Clock3, "enquiries"],
    ["Custom orders", overview.customOrders, Scissors, "orders"],
  ];
  return (
    <>
      <div className="ko-stats">
        {cards.map(([name, value, Icon, dest]) => (
          <button key={name} onClick={() => setTab(dest)}>
            <span>
              <Icon size={18} />
              {name}
            </span>
            <strong>{value ?? "—"}</strong>
            {name === "Order value" && <small>Excludes cancelled orders</small>}
            {name === "Total orders" && <small>All time</small>}
            {name === "Awaiting dispatch" && (
              <small>Ordered or processing</small>
            )}
            {name === "Custom orders" && <small>All tailoring requests</small>}
          </button>
        ))}
      </div>
      <div className="ko-split">
        <section>
          <div className="ko-title">
            <h2>Recent orders</h2>
            <button onClick={() => setTab("orders")}>
              View all <ArrowRight size={15} />
            </button>
          </div>
          {!orders.length && (
            <p className="ko-empty">New orders will appear here.</p>
          )}
          {orders.slice(0, 5).map((o) => (
            <button key={o._id} className="ko-sale" onClick={() => inspect(o)}>
              <div>
                <b>{buyer(o)}</b>
                <small>
                  {o.orderId || o._id} · {day(o.createdAt)}
                </small>
              </div>
              <Status value={o.status} />
              <b>{money(o.totalINR)}</b>
              <ChevronRight size={15} />
            </button>
          ))}
        </section>
        <section className="ko-actions">
          <h2>Quick actions</h2>
          {[
            [Package, "Products", overview.products, "products"],
            [Store, "Inventory", null, "inventory"],
            [Users, "Customers", overview.users, "users"],
            [Megaphone, "Announcement", null, "announcement"],
            [Download, "Export reports", null, "excel"],
          ].map(([Icon, label, count, dest]) => (
            <button key={dest} onClick={() => setTab(dest)}>
              <Icon size={18} />
              {label}
              <span>{count}</span>
              <ChevronRight size={15} />
            </button>
          ))}
        </section>
      </div>
    </>
  );
}
function TableToolbar({ value, onChange, placeholder, count }) {
  return (
    <div className="ko-bar flex items-center justify-between border-b border-[#eee7dc] px-5 py-4">
      <div className="relative w-full max-w-xs">
        <Search
          size={16}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-[#a69b89]"
        />
        <input
          type="search" aria-label={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-xl border border-[#ddd3c2] py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[#a88555]"
        />
      </div>
      {value&&<button className="kc-filter-reset" onClick={()=>onChange("")}>Clear search</button>}
      <span className="text-xs font-bold text-[#a69b89]" role="status">
        {count} {count === 1 ? "record" : "records"}
      </span>
    </div>
  );
}

function ProductTable({ products, editProduct, deleteProduct, restoreProduct, selected, toggle, toggleMatching, selectable }) {
  const eligible=products.filter(p=>!p.isDemo&&p.status!=="archived"), selectedCount=eligible.filter(p=>selected.has(String(p._id))).length;
  const all=eligible.length>0&&selectedCount===eligible.length;
  const check=React.useRef(null);
  useEffect(()=>{if(check.current)check.current.indeterminate=selectedCount>0&&!all;},[selectedCount,all]);
  if (!products.length)
    return <p className="ko-empty">No matching products.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[620px] text-sm">
        <thead className="bg-[#faf7f1] text-left text-[10px] uppercase tracking-wider text-[#928778]">
          <tr>
            {selectable&&<th className="kc-product-check"><input ref={check} type="checkbox" aria-label="Select all matching products" checked={all} disabled={!eligible.length} onChange={toggleMatching}/></th>}
            <th className="px-5 py-3">Product</th>
            <th className="px-5 py-3">Collection</th>
            <th className="px-5 py-3">Price</th>
            <th className="px-5 py-3">Stock</th>
            <th className="px-5 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#f0ebe2]">
          {products.map((product) => (
            <tr key={product._id} className={`transition hover:bg-[#fcfaf6] ${selected.has(String(product._id))?"kc-product-selected":""}`}>
              {selectable&&<td className="kc-product-check" data-label="Select"><input type="checkbox" aria-label={"Select "+product.title} checked={selected.has(String(product._id))} disabled={product.isDemo||product.status==="archived"} onChange={()=>toggle(product._id)}/></td>}
              <td data-label="Product" className="px-5 py-4">
                <div className="flex items-center gap-3">
                  {product.img ? (
                    <img
                      src={product.img}
                      alt=""
                      className="h-12 w-12 rounded-xl object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#f1eadf]">
                      <Package size={18} />
                    </div>
                  )}
                  <span className="font-bold">
                    {product.isDemo && "Demo · "}
                    {product.title}
                    <small className="block font-normal">
                      {product.productCode || product.sku || product._id} · {product.status || "published"}
                    </small>
                  </span>
                </div>
              </td>
              <td data-label="Collection" className="px-5 py-4 capitalize">
                {product.collections?.join(", ") || product.section}
              </td>
              <td data-label="Price" className="px-5 py-4 font-bold">
                {money(product.price)}{product.sellingUnit==="metre" && " / m"}
              </td>
              <td data-label="Stock" className="px-5 py-4">
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-bold ${Number(product.stock) > 0 ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}
                >
                  {product.stock || 0}{product.sellingUnit==="metre" && " m"}
                </span>
              </td>
              <td data-label="Actions" className="px-5 py-4">
                <div className="flex justify-end gap-1">
                  {!product.isDemo && product.status === "archived" && (
                    <button type="button" onClick={() => restoreProduct(product)}
                      className="rounded-lg border border-[#dfd5c4] px-3 py-2 text-sm font-bold text-[#551927] hover:bg-[#faf7f1]">
                      Restore
                    </button>
                  )}
                  {!product.isDemo && product.status !== "archived" && (
                    <>
                      <button
                        onClick={() => editProduct(product)}
                        className="rounded-lg p-2 text-[#92703d] transition hover:bg-[#f3ecdf]"
                        title="Edit"
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        onClick={() => deleteProduct(product)}
                        className="rounded-lg p-2 text-red-600 transition hover:bg-red-50"
                        title="Archive"
                      >
                        <Archive size={16} />
                      </button>
                    </>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const buyer = (o) => o.customer?.name || o.user?.username || "Customer";
const day = (d) =>
  d
    ? new Date(d).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
function Status({ value }) {
  return (
    <span className="ko-badge" data-state={value}>
      {value || "Unknown"}
    </span>
  );
}
function OrderInfo({ order: o, close }) {
  const ref = React.useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  const customer = o.customer || {},
    a = o.shippingAddress || {};
  return (
    <dialog
      className="ko-info"
      ref={ref}
      aria-label="Order details"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section>
        <div className="ko-title">
          <h2>{o.orderId || "Order details"}</h2>
          <button aria-label="Close details" onClick={close}>
            <X />
          </button>
        </div>
        <p>
          {day(o.createdAt)}　<Status value={o.status} />
        </p>
        <h3>{buyer(o)}</h3>
        <p>
          {customer.email || o.user?.email}　{customer.phone || o.user?.phone}
        </p>
        <h3>Delivery address</h3>
        <p>{[a.firstName, a.lastName].filter(Boolean).join(" ")}</p>
        <p>
          {[
            a.addressLine1,
            a.addressLine2,
            a.city,
            a.state,
            a.postalCode,
            a.country,
          ]
            .filter(Boolean)
            .join(", ") || o.deliveryText || "No shipping address recorded"}
        </p>
        <h3>Order items</h3>
        {o.items?.map((item, i) => (
          <div key={i} className="ko-item">
            <div>
              {item.title} × {item.quantity}
              <small>
                {[item.size, item.colour || item.color, item.sku]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </div>
            <b>{money(item.price * item.quantity)}</b>
          </div>
        ))}
        <div className="ko-item">
          <b>Order total</b>
          <b>{money(o.totalINR)}</b>
        </div>
      </section>
    </dialog>
  );
}
function CustomOrderDetailsModal({ order, onClose, updateStatus }) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previousPadding = document.body.style.paddingRight;
    const scrollbarWidth =
      window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0)
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPadding;
    };
  }, []);

  const measurements = order.measurements
    ? Object.entries(order.measurements).filter(
        ([, value]) => value !== undefined && value !== null && value !== "",
      )
    : [];
  const label = (key) =>
    key.replace(/([A-Z])/g, " $1").replace(/^./, (char) => char.toUpper());
  const emailSubject = encodeURIComponent(
    `Regarding your custom order ${order.orderId || ""}`,
  );
  const emailBody = encodeURIComponent(
    `Hello ${order.fullName},\n\nWe are contacting you about your Khan's Couture custom order ${order.orderId || ""}.\n\n`,
  );

  const Detail = ({ title, value }) =>
    value ? (
      <div className="rounded-xl border border-[#eee7dc] bg-[#fcfaf6] p-3">
        <p className="text-[9px] font-bold uppercase tracking-widest text-[#a18457]">
          {title}
        </p>
        <p className="mt-1 text-sm leading-6 text-[#5e554b]">{value}</p>
      </div>
    ) : null;

  return (
    <motion.div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-[#180f0d]/65 p-2 backdrop-blur-sm sm:p-5"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={onClose}
    >
      <motion.section
        role="dialog"
        aria-modal="true"
        aria-label="Custom order details"
        onMouseDown={(event) => event.stopPropagation()}
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
        className="max-h-[94vh] w-full max-w-5xl overflow-y-auto rounded-[24px] bg-[#fffdf9] shadow-2xl"
      >
        <div className="sticky top-0 z-10 flex items-start justify-between border-b border-[#eee7dc] bg-[#fffdf9]/95 px-5 py-4 backdrop-blur sm:px-7">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-widest text-[#a18457]">
              Custom order enquiry
            </p>
            <h2 className="mt-1 font-serifFancy text-2xl font-bold text-brand-navy">
              {order.fullName}
            </h2>
            <p className="mt-1 text-xs font-bold text-[#92703d]">
              {order.orderId || "Order ID pending"} ·{" "}
              {order.customerId || "Customer ID pending"}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full border border-[#e4dac8] p-2 text-[#746a61] transition hover:bg-[#f5efe5]"
            aria-label="Close details"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid gap-5 p-5 sm:p-7 lg:grid-cols-[.8fr_1.2fr]">
          <div className="space-y-5">
            <section className="rounded-[20px] bg-brand-navy p-5 text-white">
              <p className="text-[9px] font-bold uppercase tracking-widest text-[#d7bc82]">
                Customer contact
              </p>
              <div className="mt-4 space-y-3">
                <p className="text-lg font-bold">{order.fullName}</p>
                <p className="flex items-start gap-2 text-sm text-white/75">
                  <MapPin size={16} className="mt-0.5 flex-none" />
                  {order.address || "No address provided"}
                </p>
              </div>
              <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
                <a
                  href={`tel:${order.phone}`}
                  className="flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-bold text-brand-navy transition hover:bg-[#d7bc82]"
                >
                  <Phone size={16} />
                  Call customer
                </a>
                <a
                  href={`mailto:${order.email}?subject=${emailSubject}&body=${emailBody}`}
                  className="flex items-center justify-center gap-2 rounded-xl border border-white/20 px-4 py-3 text-sm font-bold text-white transition hover:bg-white/10"
                >
                  <Mail size={16} />
                  Email customer
                </a>
              </div>
              <div className="mt-4 space-y-1 text-xs text-white/70">
                <p>{order.phone || "No phone number"}</p>
                <p className="break-all">{order.email || "No email address"}</p>
              </div>
            </section>

            <section>
              <div className="mb-3 flex items-center justify-between">
                <p className="text-[9px] font-bold uppercase tracking-widest text-[#a18457]">
                  Uploaded references
                </p>
                <span className="text-xs text-[#918678]">
                  {order.designImages?.length || 0} image(s)
                </span>
              </div>
              {order.designImages?.length ? (
                <div className="grid grid-cols-2 gap-3">
                  {order.designImages.map((image, index) => {
                    const imageUrl = resolveUploadUrl(image);
                    return (
                      <a
                        key={`${image}-${index}`}
                        href={imageUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="group relative overflow-hidden rounded-xl border border-[#e7dfd2] bg-[#eee6da]"
                      >
                        <img
                          src={imageUrl}
                          alt={`Customer reference ${index + 1}`}
                          className="h-36 w-full object-cover transition duration-500 group-hover:scale-105"
                        />
                        <span className="absolute bottom-2 right-2 rounded-full bg-white/90 px-2 py-1 text-[9px] font-bold text-brand-navy">
                          View full size
                        </span>
                      </a>
                    );
                  })}
                </div>
              ) : (
                <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-[#d9cdb9] bg-[#faf7f1] text-[#918678]">
                  <ImageIcon size={22} />
                  <span className="ml-2 text-xs">No images uploaded</span>
                </div>
              )}
            </section>
          </div>

          <div className="space-y-5">
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Detail title="Order type" value={order.orderType} />
              <Detail title="Outfit type" value={order.outfitType} />
              <Detail title="Preferred color" value={order.color} />
              <Detail title="Budget" value={order.budget} />
              <Detail
                title="Delivery date"
                value={
                  order.deliveryDate
                    ? new Date(order.deliveryDate).toLocaleDateString()
                    : ""
                }
              />
              <Detail
                title="Submitted"
                value={
                  order.createdAt
                    ? new Date(order.createdAt).toLocaleString()
                    : ""
                }
              />
            </section>

            <section className="rounded-[20px] border border-[#e2d8c8] bg-white p-5">
              <div className="flex items-center gap-2">
                <Ruler size={18} className="text-[#92703d]" />
                <h3 className="font-serifFancy text-lg font-bold">
                  Measurements
                </h3>
              </div>
              {measurements.length ? (
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {measurements.map(([key, value]) => (
                    <div
                      key={key}
                      className="rounded-xl bg-[#f7f3ec] px-3 py-3"
                    >
                      <p className="text-[9px] font-bold uppercase tracking-wider text-[#918678]">
                        {label(key)}
                      </p>
                      <p className="mt-1 font-bold text-brand-navy">{value}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-sm text-[#918678]">
                  No measurements were provided.
                </p>
              )}
            </section>

            <section className="grid gap-3">
              <Detail
                title="Fabric preference"
                value={order.fabricPreference}
              />
              <Detail
                title="Embroidery details"
                value={order.embroideryDetails}
              />
              <Detail
                title="Special instructions"
                value={order.specialInstructions}
              />
              {order.orderType === "Wedding Order" && (
                <>
                  <Detail title="Wedding pieces" value={order.weddingPieces} />
                  <Detail title="Wedding notes" value={order.weddingNotes} />
                </>
              )}
            </section>

            <section className="flex flex-col gap-3 rounded-[20px] border border-[#e2d8c8] bg-white p-5 sm:flex-row sm:items-center">
              <CalendarDays size={18} className="text-[#92703d]" />
              <div className="flex-1">
                <p className="text-[9px] font-bold uppercase tracking-widest text-[#a18457]">
                  Order status
                </p>
                <p className="mt-1 text-xs text-[#918678]">
                  Update the current custom-order progress.
                </p>
              </div>
              <select
                value={order.status}
                onChange={(event) => updateStatus(event.target.value)}
                className="rounded-xl border border-[#ddd3c2] px-3 py-3 text-sm font-bold outline-none"
              >
                <option>Pending</option>
                <option>In Progress</option>
                <option>Completed</option>
              </select>
            </section>
          </div>
        </div>
      </motion.section>
    </motion.div>
  );
}

function CustomCard({
  remove,
  order,
  authFetch,
  refresh,
  showToast,
  openDetails,
}) {
  const firstImage = order.designImages?.[0];
  const firstImageUrl = resolveUploadUrl(firstImage);
  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="overflow-hidden rounded-[22px] border border-[#dfd5c4] bg-white shadow-[0_14px_40px_rgba(71,7,7,.04)]"
    >
      <button
        onClick={() => openDetails(order)}
        className="block w-full bg-[#eee6da] text-left"
      >
        {firstImageUrl ? (
          <img
            src={firstImageUrl}
            alt={order.fullName}
            className="h-48 w-full object-cover transition duration-500 hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-48 items-center justify-center text-[#a18457]">
            <ImageIcon size={34} />
            <span className="ml-2 text-xs font-bold uppercase tracking-widest">
              No reference uploaded
            </span>
          </div>
        )}
      </button>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-widest text-[#a18457]">
              {order.orderType || "Custom order"} ·{" "}
              {order.outfitType || "Custom outfit"}
            </p>
            <h3 className="mt-1 font-serifFancy text-xl font-bold">
              {order.fullName}
            </h3>
          </div>
          <span className="rounded-full bg-[#f4ecdf] px-2.5 py-1 text-[10px] font-bold text-[#92703d]">
            {order.status}
          </span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-bold">
          <span className="rounded-lg bg-brand-navy px-2.5 py-1.5 text-white">
            Order: {order.orderId || "—"}
          </span>
          <span className="rounded-lg bg-[#f4ecdf] px-2.5 py-1.5 text-[#92703d]">
            Customer: {order.customerId || "—"}
          </span>
        </div>
        <div className="mt-4 space-y-2 text-sm">
          <a
            href={`mailto:${order.email}`}
            className="flex items-center gap-2 text-[#71675d] hover:text-brand-navy"
          >
            <Mail size={15} />
            {order.email}
          </a>
          <a
            href={`tel:${order.phone}`}
            className="flex items-center gap-2 text-[#71675d] hover:text-brand-navy"
          >
            <Phone size={15} />
            {order.phone}
          </a>
        </div>
        <div className="mt-5 flex gap-2">
          <button
            onClick={() => openDetails(order)}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-brand-navy px-3 py-3 text-xs font-bold text-white transition hover:bg-[#5b0c0c]"
          >
            <Eye size={15} />
            View full details
          </button>
          <button
            title="Delete custom order"
            aria-label="Delete custom order"
            onClick={() => remove(order)}
          >
            <Trash2 size={16} />
          </button>
          <select
            aria-label="Custom order status"
            value={order.status}
            onChange={async (e) => {
              try {
                await authFetch(`/custom-orders/${order._id}`, {
                  method: "PUT",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ status: e.target.value }),
                });
                showToast("Custom order updated");
                refresh();
              } catch (err) {
                showToast(err.message, "error");
              }
            }}
            className="w-[118px] rounded-xl border border-[#ddd3c2] px-2 py-2 text-xs font-bold outline-none"
          >
            <option>Pending</option>
            <option>In Progress</option>
            <option>Completed</option>
          </select>
        </div>
      </div>
    </motion.article>
  );
}

function UserTable({ users, updateRole }) {
  if (!users.length) return <p className="ko-empty">No matching users.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[700px] text-sm">
        <thead className="bg-[#faf7f1] text-left text-[10px] uppercase tracking-wider text-[#928778]">
          <tr>
            <th className="px-5 py-3">Customer ID</th>
            <th className="px-5 py-3">Customer</th>
            <th className="px-5 py-3">Email</th>
            <th className="px-5 py-3">Phone</th>
            <th className="px-5 py-3">Role</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#f0ebe2]">
          {users.map((user) => (
            <tr key={user._id} className="hover:bg-[#fcfaf6]">
              <td
                data-label="Customer ID"
                className="px-5 py-4 font-bold text-[#92703d]"
              >
                {user.role==="admin"&&user.adminId || user.customerId || "—"}
              </td>
              <td data-label="Customer" className="px-5 py-4 font-bold">
                {user.username}
              </td>
              <td data-label="Email" className="px-5 py-4">
                {user.email}
              </td>
              <td data-label="Phone" className="px-5 py-4">
                {user.phone || "—"}
              </td>
              <td data-label="Role" className="px-5 py-4">
                <select
                  aria-label={"Role for " + user.email}
                  value={user.role || "customer"}
                  onChange={(e) => updateRole(user._id, e.target.value)}
                  className="rounded-lg border border-[#ddd3c2] px-3 py-2 text-xs font-bold outline-none"
                >
                  <option value="customer">Customer</option>
                  <option value="admin">Admin</option>
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ExcelPanel({
  exportDataType,
  setExportDataType,
  exportSheetName,
  setExportSheetName,
  workbook,
  setWorkbook,
  exportExcel,
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto max-w-2xl rounded-[24px] border border-[#dfd5c4] bg-white p-6 shadow-[0_18px_45px_rgba(71,7,7,.06)] sm:p-8"
    >
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-navy text-[#d7bc82]">
        <FileSpreadsheet size={26} />
      </div>
      <h2 className="mt-5 font-serifFancy text-3xl font-bold">
        Export business report
      </h2>
      <p className="mt-2 max-w-xl text-sm leading-6 text-[#746a61]">
        Choose customer or order data, enter the target sheet name, and
        optionally upload an existing workbook. Existing matching sheets are
        appended; missing sheets are created automatically.
      </p>
      <label className="mt-7 block text-[10px] font-bold uppercase tracking-widest text-[#92703d]">
        Sheet to export
      </label>
      <select
        value={exportDataType}
        onChange={(e) => {
          const type = e.target.value;
          setExportDataType(type);
          setExportSheetName(
            type === "customers"
              ? "Customers"
              : type === "orders"
                ? "Orders"
                : "",
          );
        }}
        className={`${inputClass} mt-2`}
      >
        <option value="customers">Customers</option>
        <option value="orders">Orders</option>
        <option value="all">Export All Data</option>
      </select>
      <label className="mt-5 block text-[10px] font-bold uppercase tracking-widest text-[#92703d]">
        Sheet name
      </label>
      {exportDataType === "all" ? (
        <div
          className={`${inputClass} mt-2 flex items-center bg-[#f7f4ef] text-[#746a61]`}
        >
          Automatic: Customers + Orders
        </div>
      ) : (
        <input
          value={exportSheetName}
          maxLength={31}
          onChange={(e) => setExportSheetName(e.target.value)}
          placeholder="Customers or Orders"
          className={`${inputClass} mt-2`}
        />
      )}
      <label className="mt-5 block text-[10px] font-bold uppercase tracking-widest text-[#92703d]">
        Existing workbook{" "}
        <span className="normal-case tracking-normal text-[#aaa08f]">
          (optional)
        </span>
      </label>
      <input
        type="file"
        accept=".xlsx,.xls"
        onChange={(e) => setWorkbook(e.target.files?.[0] || null)}
        className={`${inputClass} mt-2 file:mr-4 file:rounded-lg file:border-0 file:bg-[#f1eadf] file:px-3 file:py-2 file:text-xs file:font-bold file:text-brand-navy`}
      />
      <button
        onClick={exportExcel}
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-navy py-4 text-sm font-bold text-white shadow-lg shadow-brand-navy/10 transition hover:-translate-y-0.5 hover:bg-[#5b0c0c]"
      >
        <Download size={17} />
        {workbook ? "Update selected workbook" : "Download new workbook"}
      </button>
    </motion.section>
  );
}
