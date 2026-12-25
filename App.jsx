import React, { useState, useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { QRCodeCanvas } from 'qrcode.react';
import { MapContainer, TileLayer, Marker, Popup, Polyline } from 'react-leaflet';
import L from 'leaflet';
import ExcelJS from 'exceljs';
import {
  Shield, MapPin, QrCode, Camera, CheckCircle, Clock,
  Play, LogOut, UserCheck, UserPlus, Download, RefreshCw, Calendar,
  Megaphone, Trash2, ClipboardList, FileSpreadsheet, RotateCcw,
  AlertTriangle, Mic, Square, Video, Mail
} from 'lucide-react';
import { supabase } from './supabaseClient';

const pendingIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-red.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

const visitedIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-green.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

const deviceIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-blue.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

// Yellow (!) Warning Pin for Flagged Issues
const flagIcon = L.divIcon({
  className: 'custom-flag-icon',
  html: `<div style="background:#facc15;color:#0f172a;border:2px solid #854d0e;border-radius:50%;width:30px;height:30px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:18px;box-shadow:0 2px 6px rgba(0,0,0,0.4);">!</div>`,
  iconSize: [30, 30],
  iconAnchor: [15, 15],
  popupAnchor: [0, -14],
});

// Distinct route colors for different security officers on the same shift
const ROUTE_COLORS = ['#2563eb', '#9333ea', '#ea580c', '#0d9488', '#db2777', '#4f46e5', '#65a30d', '#0284c7'];

function getOfficerColor(index) {
  return ROUTE_COLORS[index % ROUTE_COLORS.length];
}

// Helper: Total duration format
function formatDuration(startStr, endStr) {
  if (!startStr) return '-';
  const start = new Date(startStr);
  const end = endStr ? new Date(endStr) : new Date();
  const diffSec = Math.max(0, Math.floor((end - start) / 1000));
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (hrs > 0) return `${hrs} hr ${mins} min`;
  if (mins > 0) return `${mins} min ${secs} sec`;
  return `${secs} sec`;
}

// Helper: YYYY-MM-DD local date string
function getLocalDateKey(dateInput) {
  const d = new Date(dateInput);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function App() {
  // Persistent login using localStorage (remains logged in until manual logout)
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem('patrol_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [authMode, setAuthMode] = useState('login');

  const handleLogin = (user) => {
    localStorage.setItem('patrol_user', JSON.stringify(user));
    setCurrentUser(user);
  };

  const handleLogout = () => {
    localStorage.removeItem('patrol_user');
    setCurrentUser(null);
  };

  if (!currentUser) {
    return (
      <div style={{ minHeight: '100vh', background: '#0f172a', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
        <div style={{ background: 'white', width: '100%', maxWidth: '420px', borderRadius: '14px', padding: '28px', boxShadow: '0 10px 30px rgba(0,0,0,0.3)' }}>
          <div style={{ textAlign: 'center', marginBottom: '20px' }}>
            <Shield size={40} color="#2563eb" style={{ margin: '0 auto 8px' }} />
            <h1 style={{ fontSize: '22px', fontWeight: 'bold', color: '#0f172a' }}>Security Officer Patrol System</h1>
            <p style={{ fontSize: '13px', color: '#64748b' }}>Security Operations & Live Monitoring</p>
          </div>

          <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', background: '#f1f5f9', padding: '4px', borderRadius: '8px' }}>
            <button
              onClick={() => setAuthMode('login')}
              style={{ flex: 1, padding: '8px', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer', background: authMode === 'login' ? 'white' : 'transparent', color: authMode === 'login' ? '#0f172a' : '#64748b' }}
            >
              Login
            </button>
            <button
              onClick={() => setAuthMode('register')}
              style={{ flex: 1, padding: '8px', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer', background: authMode === 'register' ? 'white' : 'transparent', color: authMode === 'register' ? '#0f172a' : '#64748b' }}
            >
              New Officer Register
            </button>
          </div>

          {authMode === 'login' ? (
            <LoginForm onLogin={handleLogin} />
          ) : (
            <RegisterForm onRegistered={() => setAuthMode('login')} />
          )}
        </div>
      </div>
    );
  }

  return currentUser.role === 'ADMIN' ? (
    <AdminDashboard currentUser={currentUser} onLogout={handleLogout} />
  ) : (
    <OfficerDashboard currentUser={currentUser} onLogout={handleLogout} />
  );
}

// ==========================================
// 1. LOGIN & OFFICER REGISTRATION
// ==========================================
function LoginForm({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    const { data, error } = await supabase
      .from('app_users')
      .select('*')
      .eq('username', username.trim())
      .eq('password', password)
      .single();

    setLoading(false);
    if (error || !data) {
      alert('Invalid Username or Password.');
      return;
    }
    if (data.status === 'PENDING') {
      alert('Your registration is pending Admin approval.');
      return;
    }
    if (data.status === 'REJECTED') {
      alert('Your access request was rejected by the Admin.');
      return;
    }
    onLogin(data);
  };

  const handleForgotPassword = async () => {
    const userInput = window.prompt('Enter your Username to send a Forgot Password request to Admin:');
    if (!userInput || !userInput.trim()) return;

    const { data: user, error } = await supabase
      .from('app_users')
      .select('id, full_name, username')
      .eq('username', userInput.trim())
      .single();

    if (error || !user) {
      alert('Username not found. Please check and try again.');
      return;
    }

    const { error: upErr } = await supabase
      .from('app_users')
      .update({ reset_requested: true })
      .eq('id', user.id);

    if (upErr) {
      alert('Error sending request: ' + upErr.message);
    } else {
      alert(`Forgot Password request sent to Admin for ${user.full_name}. Please contact Admin.`);
    }
  };

  return (
    <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div>
        <label style={labelStyle}>User ID / Username</label>
        <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Enter your username" required style={inputStyle} />
      </div>
      <div>
        <label style={labelStyle}>Password</label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter password" required style={inputStyle} />
      </div>
      <button type="submit" disabled={loading} style={primaryBtnStyle}>
        {loading ? 'Checking...' : 'Login'}
      </button>
      <button
        type="button"
        onClick={handleForgotPassword}
        style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: '13px', fontWeight: '600', cursor: 'pointer', textDecoration: 'underline', marginTop: '2px' }}
      >
        Forgot Password?
      </button>
    </form>
  );
}

function RegisterForm({ onRegistered }) {
  const [form, setForm] = useState({ full_name: '', username: '', password: '', outlook_id: '', phone: '' });
  const [loading, setLoading] = useState(false);

  const handleRegister = async (e) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.from('app_users').insert({
      full_name: form.full_name.trim(),
      username: form.username.trim(),
      password: form.password,
      outlook_id: form.outlook_id.trim(),
      phone: form.phone.trim(),
      role: 'OFFICER',
      status: 'PENDING',
    });
    setLoading(false);
    if (error) {
      alert('Registration Error: ' + error.message);
    } else {
      alert('Registration submitted. Please wait for Admin approval to log in.');
      onRegistered();
    }
  };

  return (
    <form onSubmit={handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div>
        <label style={labelStyle}>Full Name</label>
        <input type="text" required placeholder="Ex: Selva Kumar" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} style={inputStyle} />
      </div>
      <div>
        <label style={labelStyle}>User ID / Username</label>
        <input type="text" required placeholder="Ex: selva01" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} style={inputStyle} />
      </div>
      <div>
        <label style={labelStyle}>Password</label>
        <input type="password" required placeholder="Create password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} style={inputStyle} />
      </div>
      <div>
        <label style={labelStyle}>Outlook ID</label>
        <input type="email" required placeholder="name@company.com" value={form.outlook_id} onChange={(e) => setForm({ ...form, outlook_id: e.target.value })} style={inputStyle} />
      </div>
      <div>
        <label style={labelStyle}>Phone Number</label>
        <input type="tel" required placeholder="9876543210" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} style={inputStyle} />
      </div>
      <button type="submit" disabled={loading} style={{ ...primaryBtnStyle, background: '#16a34a' }}>
        <UserPlus size={16} /> {loading ? 'Submitting...' : 'Register for Approval'}
      </button>
    </form>
  );
}

// ==========================================
// 2. ADMIN DASHBOARD (No Admin GPS Tracking)
// ==========================================
function AdminDashboard({ currentUser, onLogout }) {
  const DELETE_MASTER_PASSWORD = 'nammadhan';
  const REPORT_EMAIL = 'Cis_chellaperumal@ashokleyland.com';

  const handleDeleteSingleRound = async (roundId, officerName) => {
    const enteredPass = window.prompt(`Enter Master Delete Password to delete ${officerName}'s round:`);
    if (enteredPass === null) return;
    if (enteredPass !== DELETE_MASTER_PASSWORD) {
      alert('Incorrect Master Password. Round was not deleted.');
      return;
    }
    if (!window.confirm(`Are you sure you want to permanently delete this round for ${officerName}?`)) return;

    const { error } = await supabase.from('patrol_rounds').delete().eq('id', roundId);
    if (error) alert('Error deleting round: ' + error.message);
    else {
      alert('Round deleted successfully.');
      loadAdminData();
    }
  };

  const [tab, setTab] = useState('history'); // 'history' | 'tasks' | 'flags' | 'approvals' | 'map' | 'qr' | 'announcements'
  const [users, setUsers] = useState([]);
  const [checkpoints, setCheckpoints] = useState([]);
  const [selectedLand, setSelectedLand] = useState('ALL');
  const [mapShift, setMapShift] = useState('ALL');
  const [mapOfficer, setMapOfficer] = useState('ALL');
  const [recentRounds, setRecentRounds] = useState([]);
  const [allLogs, setAllLogs] = useState([]);
  const [officerRoutes, setOfficerRoutes] = useState([]);
  const [selectedDate, setSelectedDate] = useState(getLocalDateKey(new Date()));
  const [announcements, setAnnouncements] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [flaggedIssues, setFlaggedIssues] = useState([]);
  const [backingUp, setBackingUp] = useState(false);
  const [sendingMail, setSendingMail] = useState(false);

  // Trigger Outlook Combined Report via Supabase email_requests queue
  const handleSendOutlookCombinedReport = async () => {
    const recipients = window.prompt(
      'Enter recipient email ID(s) separated by semicolon (;) :',
      REPORT_EMAIL
    );
    if (!recipients || !recipients.trim()) return;

    setSendingMail(true);
    try {
      const { error } = await supabase.from('email_requests').insert([
        {
          requested_by: currentUser.full_name || 'Admin',
          recipient_email: recipients.trim(),
          status: 'pending',
        },
      ]);
      if (error) throw error;
      alert('Mail request sent! Outlook will deliver the combined report (Rounds + Tasks + Flagged Issues) within a few seconds.');
    } catch (err) {
      alert('Failed to trigger Outlook mail: ' + err.message);
    } finally {
      setSendingMail(false);
    }
  };

  useEffect(() => {
    loadAdminData();
    const channel = supabase
      .channel('admin-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_users' }, () => loadAdminData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'patrol_logs' }, () => loadAdminData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'patrol_rounds' }, () => loadAdminData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'officer_locations' }, () => loadAdminData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements' }, () => loadAdminData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, () => loadAdminData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'flagged_issues' }, () => loadAdminData())
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, []);

  const loadAdminData = async () => {
    const { data: uData } = await supabase.from('app_users').select('*').eq('role', 'OFFICER').order('created_at', { ascending: false });
    setUsers(uData || []);

    const { data: cpData } = await supabase.from('checkpoints').select('*').order('sequence_order');
    setCheckpoints(cpData || []);

    const threeDaysAgo = new Date();
    threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);
    threeDaysAgo.setHours(0, 0, 0, 0);

    const { data: rData } = await supabase
      .from('patrol_rounds')
      .select('*')
      .gte('started_at', threeDaysAgo.toISOString())
      .order('started_at', { ascending: false });

    const roundsList = rData || [];
    setRecentRounds(roundsList);

    if (roundsList.length > 0) {
      const roundIds = roundsList.map((r) => r.id);
      const { data: lData } = await supabase
        .from('patrol_logs')
        .select('*')
        .in('round_id', roundIds)
        .order('scanned_at', { ascending: true });
      setAllLogs(lData || []);

      const activeRounds = roundsList.filter((r) => r.status === 'IN_PROGRESS');
      if (activeRounds.length > 0) {
        const activeRoundIds = activeRounds.map((r) => r.id);
        const { data: locData } = await supabase
          .from('officer_locations')
          .select('round_id, latitude, longitude, recorded_at')
          .in('round_id', activeRoundIds)
          .order('recorded_at', { ascending: true });

        const grouped = activeRounds.map((round, idx) => {
          const pts = (locData || [])
            .filter((l) => l.round_id === round.id)
            .map((l) => [l.latitude, l.longitude]);
          return {
            roundId: round.id,
            officerName: round.officer_name,
            shift: round.shift,
            land: round.land,
            color: getOfficerColor(idx),
            points: pts,
          };
        });
        setOfficerRoutes(grouped);
      } else {
        setOfficerRoutes([]);
      }
    } else {
      setAllLogs([]);
      setOfficerRoutes([]);
    }

    const { data: annData } = await supabase.from('announcements').select('*').order('created_at', { ascending: false });
    setAnnouncements(annData || []);

    const { data: tData } = await supabase.from('tasks').select('*').order('created_at', { ascending: false });
    setTasks(tData || []);

    const { data: fData } = await supabase.from('flagged_issues').select('*').order('created_at', { ascending: false });
    setFlaggedIssues(fData || []);
  };

  const updateUserStatus = async (userId, newStatus) => {
    await supabase.from('app_users').update({ status: newStatus }).eq('id', userId);
    loadAdminData();
  };

  const clearResetRequest = async (userId) => {
    await supabase.from('app_users').update({ reset_requested: false }).eq('id', userId);
    loadAdminData();
  };

  const last3Dates = [0, 1, 2].map((offset) => {
    const d = new Date();
    d.setDate(d.getDate() - offset);
    const key = getLocalDateKey(d);
    const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    return { key, label: offset === 0 ? `Today (${label})` : offset === 1 ? `Yesterday (${label})` : label };
  });

  const pendingCount = users.filter((u) => u.status === 'PENDING').length;
  const resetRequests = users.filter((u) => u.reset_requested === true);
  const submittedTasksCount = tasks.filter((t) => t.status === 'SUBMITTED').length;
  const openFlaggedIssues = flaggedIssues.filter((f) => f.status !== 'closed');
  const filteredCheckpoints = selectedLand === 'ALL' ? checkpoints : checkpoints.filter((c) => c.land === selectedLand);
  const roundsForDate = recentRounds.filter((r) => getLocalDateKey(r.started_at) === selectedDate);

  // CSV Export (text only)
  const handleExportCSV = () => {
    if (roundsForDate.length === 0) return alert('No patrol rounds found on this date to export.');

    const headers = [
      'Date', 'Officer Name', 'Shift', 'Land',
      'Round Start', 'Round End', 'Total Duration', 'Status',
      'Checkpoint Code', 'Checkpoint Name', 'Scan Time', 'Remarks', 'Photo URL', 'Video URL'
    ];

    const rows = [];
    roundsForDate.forEach((round) => {
      const rLogs = allLogs.filter((l) => l.round_id === round.id);
      const startTime = new Date(round.started_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
      const endTime = round.ended_at ? new Date(round.ended_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }) : 'In Progress';
      const duration = formatDuration(round.started_at, round.ended_at);

      if (rLogs.length === 0) {
        rows.push([selectedDate, round.officer_name, round.shift, round.land, startTime, endTime, duration, round.status, '-', '-', '-', 'No scans yet', '-', '-']);
      } else {
        rLogs.forEach((log) => {
          const cp = checkpoints.find((c) => c.id === log.checkpoint_id);
          const scanTime = new Date(log.scanned_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
          rows.push([
            selectedDate, round.officer_name, round.shift, round.land, startTime, endTime, duration, round.status,
            cp ? cp.checkpoint_code : 'Unknown', cp ? cp.name : 'Unknown', scanTime, log.remarks || '', log.photo_url || '', log.video_url || ''
          ]);
        });
      }
    });

    const csvContent = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Patrol_Report_${selectedDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Excel (.xlsx) Backup WITH Embedded Real Images
  const handleBackupWithImages = async (openMailClient = false) => {
    if (roundsForDate.length === 0) return alert('No patrol rounds found on this date to back up.');
    setBackingUp(true);
    try {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet(`Patrol ${selectedDate}`);

      sheet.columns = [
        { header: 'Date', key: 'date', width: 13 },
        { header: 'Officer Name', key: 'officer', width: 18 },
        { header: 'Shift', key: 'shift', width: 10 },
        { header: 'Land', key: 'land', width: 12 },
        { header: 'Round Start', key: 'start', width: 12 },
        { header: 'Round End', key: 'end', width: 12 },
        { header: 'Duration', key: 'duration', width: 14 },
        { header: 'Checkpoint', key: 'cp', width: 22 },
        { header: 'Scan Time', key: 'scanTime', width: 13 },
        { header: 'Remarks', key: 'remarks', width: 24 },
        { header: 'Photo / Video', key: 'photo', width: 22 },
      ];

      sheet.getRow(1).font = { bold: true };

      let rowIndex = 2;
      for (const round of roundsForDate) {
        const rLogs = allLogs.filter((l) => l.round_id === round.id);
        const startTime = new Date(round.started_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
        const endTime = round.ended_at ? new Date(round.ended_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }) : 'In Progress';
        const duration = formatDuration(round.started_at, round.ended_at);

        if (rLogs.length === 0) {
          sheet.addRow({
            date: selectedDate, officer: round.officer_name, shift: round.shift, land: round.land,
            start: startTime, end: endTime, duration, cp: '-', scanTime: '-', remarks: 'No scans yet', photo: '-',
          });
          rowIndex++;
        } else {
          for (const log of rLogs) {
            const cp = checkpoints.find((c) => c.id === log.checkpoint_id);
            const scanTime = new Date(log.scanned_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });

            const row = sheet.addRow({
              date: selectedDate, officer: round.officer_name, shift: round.shift, land: round.land,
              start: startTime, end: endTime, duration,
              cp: cp ? `${cp.checkpoint_code} - ${cp.name}` : 'Unknown',
              scanTime, remarks: log.remarks || '', photo: log.video_url ? `Video: ${log.video_url}` : '',
            });

            row.height = 75;

            if (log.photo_url) {
              try {
                const res = await fetch(log.photo_url);
                if (res.ok) {
                  const arrayBuffer = await res.arrayBuffer();
                  const imageId = workbook.addImage({ buffer: arrayBuffer, extension: 'jpeg' });
                  sheet.addImage(imageId, {
                    tl: { col: 10, row: rowIndex - 1 },
                    ext: { width: 110, height: 85 },
                  });
                }
              } catch (e) {
                row.getCell('photo').value = 'Image load failed';
              }
            }
            rowIndex++;
          }
        }
      }

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Patrol_Backup_${selectedDate}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);

      if (openMailClient) {
        const subject = encodeURIComponent(`Daily Patrol Rounds Report - ${selectedDate}`);
        const body = encodeURIComponent(`Hi,\n\nPlease find attached the Daily Security Patrol Rounds Excel report (Patrol_Backup_${selectedDate}.xlsx) downloaded just now.\n\nTotal Rounds: ${roundsForDate.length}\n\nRegards,\nSecurity Admin`);
        window.location.href = `mailto:${REPORT_EMAIL}?subject=${subject}&body=${body}`;
      }
    } catch (err) {
      alert('Excel Backup Error: ' + err.message);
    } finally {
      setBackingUp(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: '#f1f5f9' }}>
      <header style={{ background: '#0f172a', color: 'white', padding: '14px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Shield size={26} color="#38bdf8" />
          <div>
            <h1 style={{ fontSize: '18px', fontWeight: 'bold' }}>Admin Control Center</h1>
            <p style={{ fontSize: '12px', color: '#94a3b8' }}>Logged in as {currentUser.full_name}</p>
          </div>
        </div>

        <nav style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button onClick={() => setTab('history')} style={navBtnStyle(tab === 'history')}>
            <Calendar size={16} /> Rounds (3 Days)
          </button>
          <button onClick={() => setTab('tasks')} style={navBtnStyle(tab === 'tasks')}>
            <ClipboardList size={16} /> Assign Task {submittedTasksCount > 0 && `(${submittedTasksCount})`}
          </button>
          <button onClick={() => setTab('flags')} style={navBtnStyle(tab === 'flags')}>
            <AlertTriangle size={16} color={tab === 'flags' ? '#0f172a' : '#facc15'} /> Flagged Issues {openFlaggedIssues.length > 0 && `(${openFlaggedIssues.length})`}
          </button>
          <button onClick={() => setTab('approvals')} style={navBtnStyle(tab === 'approvals')}>
            <UserCheck size={16} /> Approvals {(pendingCount + resetRequests.length) > 0 && `(${pendingCount + resetRequests.length})`}
          </button>
          <button onClick={() => setTab('map')} style={navBtnStyle(tab === 'map')}>
            <MapPin size={16} /> Live Map
          </button>
          <button onClick={() => setTab('qr')} style={navBtnStyle(tab === 'qr')}>
            <QrCode size={16} /> Print QRs
          </button>
          <button onClick={() => setTab('announcements')} style={navBtnStyle(tab === 'announcements')}>
            <Megaphone size={16} /> Announcements
          </button>
          <button onClick={onLogout} style={{ ...navBtnStyle(false), background: '#dc2626' }}>
            <LogOut size={16} /> Logout
          </button>
        </nav>
      </header>

      <main style={{ flex: 1 }}>
        {/* TAB 1: LAST 3 DAYS ROUNDS REPORT */}
        {tab === 'history' && (
          <div style={{ maxWidth: '1050px', margin: '24px auto', padding: '0 16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
              <div>
                <h2 style={{ fontSize: '20px', color: '#0f172a' }}>Patrol Rounds Report (Last 3 Days)</h2>
                <p style={{ fontSize: '13px', color: '#64748b' }}>View who patrolled, start/end time, total duration, scanned QRs & remarks</p>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <select
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', background: 'white', fontWeight: '600' }}
                >
                  {last3Dates.map((d) => (
                    <option key={d.key} value={d.key}>{d.label}</option>
                  ))}
                </select>
                <button
                  onClick={handleExportCSV}
                  style={{ padding: '8px 12px', borderRadius: '8px', border: 'none', background: '#16a34a', color: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '600' }}
                >
                  <Download size={14} /> Export CSV
                </button>
                <button
                  onClick={() => handleBackupWithImages(false)}
                  disabled={backingUp}
                  style={{ padding: '8px 12px', borderRadius: '8px', border: 'none', background: '#2563eb', color: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '600' }}
                >
                  <FileSpreadsheet size={14} /> {backingUp ? 'Generating...' : 'Backup Excel'}
                </button>
                <button
                  onClick={handleSendOutlookCombinedReport}
                  disabled={sendingMail}
                  style={{ padding: '8px 12px', borderRadius: '8px', border: 'none', background: '#0f172a', color: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '600' }}
                >
                  <Mail size={14} /> {sendingMail ? 'Sending...' : 'Send Mail (Combined)'}
                </button>
                <button onClick={loadAdminData} style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <RefreshCw size={14} /> Refresh
                </button>
              </div>
            </div>

            {roundsForDate.length === 0 ? (
              <div style={{ background: 'white', padding: '40px', borderRadius: '12px', textAlign: 'center', color: '#64748b', boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}>
                No patrol rounds recorded on this date.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                {roundsForDate.map((round) => {
                  const rLogs = allLogs.filter((l) => l.round_id === round.id);
                  const startTimeStr = new Date(round.started_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
                  const endTimeStr = round.ended_at ? new Date(round.ended_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }) : 'In Progress';
                  const durationStr = formatDuration(round.started_at, round.ended_at);

                  return (
                    <div key={round.id} style={{ background: 'white', borderRadius: '12px', padding: '18px', boxShadow: '0 2px 10px rgba(0,0,0,0.06)', borderLeft: `5px solid ${round.status === 'COMPLETED' ? '#16a34a' : '#2563eb'}` }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px', marginBottom: '12px' }}>
                        <div>
                          <h3 style={{ fontSize: '17px', color: '#0f172a' }}>
                            👮 {round.officer_name}
                            <span style={{ marginLeft: '8px', fontSize: '12px', background: '#e0f2fe', color: '#0369a1', padding: '3px 8px', borderRadius: '999px' }}>
                              {round.shift} • {round.land}
                            </span>
                          </h3>
                          <p style={{ fontSize: '13px', color: '#475569', marginTop: '4px' }}>
                            <strong>Started:</strong> {startTimeStr} &nbsp;|&nbsp;
                            <strong>Ended:</strong> {endTimeStr} &nbsp;|&nbsp;
                            <strong>Total Time:</strong> <span style={{ color: '#2563eb', fontWeight: 'bold' }}>{durationStr}</span>
                          </p>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{
                            padding: '4px 12px', borderRadius: '999px', fontSize: '12px', fontWeight: 'bold',
                            background: round.status === 'COMPLETED' ? '#dcfce7' : '#dbeafe',
                            color: round.status === 'COMPLETED' ? '#166534' : '#1e40af'
                          }}>
                            {round.status === 'COMPLETED' ? 'COMPLETED' : 'IN PROGRESS'} ({rLogs.length} Scans)
                          </span>
                          <button
                            onClick={() => handleDeleteSingleRound(round.id, round.officer_name)}
                            style={{ padding: '4px 10px', borderRadius: '6px', border: 'none', background: '#dc2626', color: 'white', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}
                          >
                            Delete
                          </button>
                        </div>
                      </div>

                      {rLogs.length === 0 ? (
                        <p style={{ fontSize: '13px', color: '#94a3b8' }}>No checkpoints scanned yet in this round.</p>
                      ) : (
                        <div style={{ overflowX: 'auto' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                            <thead>
                              <tr style={{ background: '#f8fafc', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                                <th style={{ padding: '8px 10px' }}>Scan Time</th>
                                <th style={{ padding: '8px 10px' }}>Checkpoint</th>
                                <th style={{ padding: '8px 10px' }}>Remarks</th>
                                <th style={{ padding: '8px 10px' }}>Live Proof</th>
                              </tr>
                            </thead>
                            <tbody>
                              {rLogs.map((log) => {
                                const cp = checkpoints.find((c) => c.id === log.checkpoint_id);
                                return (
                                  <tr key={log.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                    <td style={{ padding: '8px 10px', whiteSpace: 'nowrap', fontWeight: '600' }}>
                                      {new Date(log.scanned_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}
                                    </td>
                                    <td style={{ padding: '8px 10px' }}>{cp ? `${cp.checkpoint_code} - ${cp.name}` : 'Unknown'}</td>
                                    <td style={{ padding: '8px 10px', color: '#334155' }}>{log.remarks}</td>
                                    <td style={{ padding: '8px 10px' }}>
                                      {log.photo_url && (
                                        <a href={log.photo_url} target="_blank" rel="noreferrer" style={{ color: '#2563eb', fontWeight: '600', textDecoration: 'underline', marginRight: '8px' }}>
                                          View Photo
                                        </a>
                                      )}
                                      {log.video_url && (
                                        <a href={log.video_url} target="_blank" rel="noreferrer" style={{ color: '#dc2626', fontWeight: '600', textDecoration: 'underline' }}>
                                          View Video
                                        </a>
                                      )}
                                      {!log.photo_url && !log.video_url && '-'}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ADMIN ASSIGN TASK */}
        {tab === 'tasks' && (
          <AdminAssignTaskTab
            currentUser={currentUser}
            officers={users.filter((u) => u.status === 'APPROVED')}
            tasks={tasks}
            onRefresh={loadAdminData}
          />
        )}

        {/* TAB 3: FLAGGED ISSUES (YELLOW ! PINS) */}
        {tab === 'flags' && (
          <FlagIssueTab
            currentUser={currentUser}
            deviceLoc={null}
            flaggedIssues={flaggedIssues}
            onRefresh={loadAdminData}
          />
        )}

        {/* TAB 4: OFFICER APPROVALS */}
        {tab === 'approvals' && (
          <div style={{ maxWidth: '900px', margin: '24px auto', padding: '0 16px' }}>
            {resetRequests.length > 0 && (
              <div style={{ background: '#fff7ed', border: '1px solid #fdba74', borderRadius: '12px', padding: '16px', marginBottom: '20px' }}>
                <h3 style={{ fontSize: '16px', color: '#9a3412', marginBottom: '10px' }}>
                  Forgot Password Requests ({resetRequests.length})
                </h3>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px', background: 'white', borderRadius: '8px', overflow: 'hidden' }}>
                    <thead>
                      <tr style={{ background: '#ffedd5', textAlign: 'left', borderBottom: '1px solid #fdba74' }}>
                        <th style={{ padding: '10px' }}>Officer Name</th>
                        <th style={{ padding: '10px' }}>Username</th>
                        <th style={{ padding: '10px' }}>Old Password</th>
                        <th style={{ padding: '10px' }}>Phone</th>
                        <th style={{ padding: '10px' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {resetRequests.map((u) => (
                        <tr key={u.id} style={{ borderBottom: '1px solid #fed7aa' }}>
                          <td style={{ padding: '10px', fontWeight: '600' }}>{u.full_name}</td>
                          <td style={{ padding: '10px' }}>{u.username}</td>
                          <td style={{ padding: '10px', fontWeight: 'bold', color: '#dc2626', fontFamily: 'monospace' }}>{u.password}</td>
                          <td style={{ padding: '10px' }}>{u.phone}</td>
                          <td style={{ padding: '10px' }}>
                            <button
                              onClick={() => clearResetRequest(u.id)}
                              style={{ background: '#0f172a', color: 'white', border: 'none', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: '600' }}
                            >
                              Mark Done
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h2>Security Officer Access Requests</h2>
              <button onClick={loadAdminData} style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <RefreshCw size={14} /> Refresh
              </button>
            </div>
            <div style={{ background: 'white', borderRadius: '12px', overflowX: 'auto', boxShadow: '0 2px 10px rgba(0,0,0,0.06)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left' }}>
                    <th style={{ padding: '12px' }}>Name</th>
                    <th style={{ padding: '12px' }}>Username</th>
                    <th style={{ padding: '12px' }}>Outlook ID</th>
                    <th style={{ padding: '12px' }}>Phone</th>
                    <th style={{ padding: '12px' }}>Status</th>
                    <th style={{ padding: '12px' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {users.length === 0 ? (
                    <tr><td colSpan="6" style={{ padding: '20px', textAlign: 'center', color: '#64748b' }}>No officer registrations yet.</td></tr>
                  ) : (
                    users.map((u) => (
                      <tr key={u.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '12px', fontWeight: '600' }}>{u.full_name}</td>
                        <td style={{ padding: '12px' }}>{u.username}</td>
                        <td style={{ padding: '12px' }}>{u.outlook_id}</td>
                        <td style={{ padding: '12px' }}>{u.phone}</td>
                        <td style={{ padding: '12px' }}>
                          <span style={{
                            padding: '4px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 'bold',
                            background: u.status === 'APPROVED' ? '#dcfce7' : u.status === 'REJECTED' ? '#fee2e2' : '#fef9c3',
                            color: u.status === 'APPROVED' ? '#166534' : u.status === 'REJECTED' ? '#991b1b' : '#854d0e'
                          }}>
                            {u.status}
                          </span>
                        </td>
                        <td style={{ padding: '12px', display: 'flex', gap: '6px' }}>
                          {u.status !== 'APPROVED' && (
                            <button onClick={() => updateUserStatus(u.id, 'APPROVED')} style={{ background: '#16a34a', color: 'white', border: 'none', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontWeight: '600' }}>Approve</button>
                          )}
                          {u.status !== 'REJECTED' && (
                            <button onClick={() => updateUserStatus(u.id, 'REJECTED')} style={{ background: '#dc2626', color: 'white', border: 'none', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontWeight: '600' }}>Reject</button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: LIVE MAP (MULTI-COLOR OFFICER ROUTES + OFFICER FILTER) */}
        {tab === 'map' && (() => {
          const mapRounds = recentRounds.filter(
            (r) =>
              getLocalDateKey(r.started_at) === selectedDate &&
              (mapShift === 'ALL' || r.shift === mapShift) &&
              (mapOfficer === 'ALL' || r.officer_name === mapOfficer)
          );
          const mapLogs = allLogs.filter((l) => mapRounds.some((r) => r.id === l.round_id));

          const visibleRoutes = officerRoutes.filter(
            (rt) =>
              (mapShift === 'ALL' || rt.shift === mapShift) &&
              (selectedLand === 'ALL' || rt.land === selectedLand) &&
              (mapOfficer === 'ALL' || rt.officerName === mapOfficer)
          );

          const uniqueOfficerNames = Array.from(new Set(recentRounds.map((r) => r.officer_name)));

          return (
            <div style={{ height: 'calc(100vh - 68px)', position: 'relative' }}>
              <div style={{ position: 'absolute', top: '12px', right: '12px', zIndex: 1000, background: 'white', padding: '10px 14px', borderRadius: '8px', boxShadow: '0 2px 10px rgba(0,0,0,0.2)', display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <select value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} style={{ padding: '6px', borderRadius: '6px', border: '1px solid #cbd5e1', fontWeight: '600' }}>
                  {last3Dates.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
                </select>
                <select value={selectedLand} onChange={(e) => setSelectedLand(e.target.value)} style={{ padding: '6px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                  <option value="ALL">All Lands</option>
                  <option value="MainLand">MainLand</option>
                  <option value="EastLand">EastLand</option>
                  <option value="WestLand">WestLand</option>
                </select>
                <select value={mapShift} onChange={(e) => setMapShift(e.target.value)} style={{ padding: '6px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                  <option value="ALL">All Shifts (A/B/C)</option>
                  <option value="A Shift">A Shift</option>
                  <option value="B Shift">B Shift</option>
                  <option value="C Shift">C Shift</option>
                </select>
                <select value={mapOfficer} onChange={(e) => setMapOfficer(e.target.value)} style={{ padding: '6px', borderRadius: '6px', border: '1px solid #cbd5e1', fontWeight: '600' }}>
                  <option value="ALL">All Officers</option>
                  {uniqueOfficerNames.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </div>

              {visibleRoutes.length > 0 && (
                <div style={{ position: 'absolute', bottom: '16px', left: '16px', zIndex: 1000, background: 'rgba(255,255,255,0.95)', padding: '10px 14px', borderRadius: '8px', boxShadow: '0 2px 10px rgba(0,0,0,0.2)', fontSize: '12px' }}>
                  <strong style={{ display: 'block', marginBottom: '6px', color: '#0f172a' }}>Live Patrol Routes</strong>
                  {visibleRoutes.map((rt) => (
                    <div key={rt.roundId} style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '3px' }}>
                      <span style={{ width: '14px', height: '4px', background: rt.color, display: 'inline-block', borderRadius: '2px' }} />
                      <span><strong>{rt.officerName}</strong> ({rt.shift} • {rt.land})</span>
                    </div>
                  ))}
                </div>
              )}

              <MapContainer center={[13.2150, 80.3203]} zoom={17} style={{ height: '100%', width: '100%' }}>
                <TileLayer attribution='&copy; OpenStreetMap' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />

                {visibleRoutes.map((rt) =>
                  rt.points.length > 1 ? (
                    <Polyline key={rt.roundId} positions={rt.points} color={rt.color} weight={5} opacity={0.85} />
                  ) : null
                )}

                {filteredCheckpoints.map((cp) => {
                  const cpLogs = mapLogs.filter((l) => l.checkpoint_id === cp.id);
                  const isVisited = cpLogs.length > 0;
                  return (
                    <Marker key={cp.id} position={[cp.latitude, cp.longitude]} icon={isVisited ? visitedIcon : pendingIcon}>
                      <Popup>
                        <div style={{ minWidth: '220px', maxHeight: '260px', overflowY: 'auto' }}>
                          <span style={{ fontSize: '11px', background: '#e2e8f0', padding: '2px 6px', borderRadius: '4px' }}>{cp.land}</span>
                          <h4 style={{ margin: '4px 0' }}>{cp.checkpoint_code}: {cp.name}</h4>
                          <p style={{ fontSize: '12px', marginBottom: '6px' }}>
                            Status: <strong style={{ color: isVisited ? 'green' : 'red' }}>
                              {isVisited ? `VISITED (${cpLogs.length} scans)` : 'PENDING'}
                            </strong>
                          </p>
                          {cpLogs.map((log) => {
                            const roundInfo = mapRounds.find((r) => r.id === log.round_id);
                            return (
                              <div key={log.id} style={{ borderTop: '1px solid #cbd5e1', paddingTop: '6px', marginTop: '6px' }}>
                                {roundInfo && <p style={{ fontSize: '12px', margin: '2px 0' }}><strong>{roundInfo.shift}:</strong> {roundInfo.officer_name}</p>}
                                <p style={{ fontSize: '11px', color: '#475569', margin: '2px 0' }}>
                                  <strong>Time:</strong> {new Date(log.scanned_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}
                                </p>
                                <p style={{ fontSize: '12px', margin: '2px 0' }}><strong>Remarks:</strong> {log.remarks}</p>
                                {log.photo_url && <img src={log.photo_url} alt="Proof" style={{ width: '100%', borderRadius: '6px', marginTop: '4px', border: '1px solid #cbd5e1' }} />}
                                {log.video_url && <video src={log.video_url} controls style={{ width: '100%', borderRadius: '6px', marginTop: '4px' }} />}
                              </div>
                            );
                          })}
                        </div>
                      </Popup>
                    </Marker>
                  );
                })}

                {/* Yellow (!) Open Flagged Issues Pins */}
                {openFlaggedIssues.map((f) => (
                  <Marker key={`flag-${f.id}`} position={[f.latitude, f.longitude]} icon={flagIcon}>
                    <Popup>
                      <div style={{ minWidth: '210px', maxHeight: '260px', overflowY: 'auto' }}>
                        <span style={{ fontSize: '11px', background: '#fef08a', color: '#854d0e', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold' }}>FLAGGED ISSUE</span>
                        <h4 style={{ margin: '6px 0 4px' }}>{f.title}</h4>
                        <p style={{ fontSize: '12px', margin: '0 0 6px' }}>{f.details}</p>
                        {f.media_url && (f.media_type === 'video' ? (
                          <video src={f.media_url} controls style={{ width: '100%', borderRadius: '6px' }} />
                        ) : (
                          <img src={f.media_url} alt="Flagged" style={{ width: '100%', borderRadius: '6px' }} />
                        ))}
                        <p style={{ fontSize: '11px', color: '#64748b', marginTop: '6px' }}>
                          By {f.created_by_name} • {new Date(f.created_at).toLocaleString('en-IN', { hour12: true })}
                        </p>
                      </div>
                    </Popup>
                  </Marker>
                ))}
              </MapContainer>
            </div>
          );
        })()}

        {/* TAB 6: PRINT & DOWNLOAD QRs */}
        {tab === 'qr' && <QRGeneratorView checkpoints={checkpoints} />}

        {/* TAB 7: ADMIN ANNOUNCEMENTS */}
        {tab === 'announcements' && (
          <AdminAnnouncementsTab currentUser={currentUser} announcements={announcements} onRefresh={loadAdminData} />
        )}
      </main>
    </div>
  );
}

// ==========================================
// 3. OFFICER DASHBOARD (With Own Rounds History Tab)
// ==========================================
function OfficerDashboard({ currentUser, onLogout }) {
  const [activeRound, setActiveRound] = useState(null);
  const [shift, setShift] = useState('A Shift');
  const [land, setLand] = useState('MainLand');
  const [checkpoints, setCheckpoints] = useState([]);
  const [allCheckpoints, setAllCheckpoints] = useState([]);
  const [logs, setLogs] = useState([]);
  const [myRounds, setMyRounds] = useState([]);
  const [myAllLogs, setMyAllLogs] = useState([]);
  const [view, setView] = useState('scan'); // 'scan' | 'map' | 'history' | 'flag' | 'tasks'
  const [showChangePwd, setShowChangePwd] = useState(false);
  const [announcements, setAnnouncements] = useState([]);
  const [myTasks, setMyTasks] = useState([]);
  const [flaggedIssues, setFlaggedIssues] = useState([]);
  const [deviceLoc, setDeviceLoc] = useState(null);

  useEffect(() => {
    checkExistingRound();
    loadAnnouncements();
    loadMyTasks();
    loadFlaggedIssues();
    loadAllCheckpoints();
    loadMyRoundsHistory();

    const flagChannel = supabase
      .channel('officer-flags')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'flagged_issues' }, () => loadFlaggedIssues())
      .subscribe();

    let watchId;
    if (navigator.geolocation) {
      watchId = navigator.geolocation.watchPosition(
        (pos) => setDeviceLoc({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => {},
        { enableHighAccuracy: true, maximumAge: 10000 }
      );
    }
    return () => {
      supabase.removeChannel(flagChannel);
      if (watchId && navigator.geolocation) navigator.geolocation.clearWatch(watchId);
    };
  }, []);

  const loadAllCheckpoints = async () => {
    const { data } = await supabase.from('checkpoints').select('*').order('sequence_order');
    setAllCheckpoints(data || []);
  };

  const loadMyRoundsHistory = async () => {
    const threeDaysAgo = new Date();
    threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);
    threeDaysAgo.setHours(0, 0, 0, 0);

    const { data: rData } = await supabase
      .from('patrol_rounds')
      .select('*')
      .eq('officer_name', currentUser.full_name)
      .gte('started_at', threeDaysAgo.toISOString())
      .order('started_at', { ascending: false });

    const list = rData || [];
    setMyRounds(list);

    if (list.length > 0) {
      const roundIds = list.map((r) => r.id);
      const { data: lData } = await supabase
        .from('patrol_logs')
        .select('*')
        .in('round_id', roundIds)
        .order('scanned_at', { ascending: true });
      setMyAllLogs(lData || []);
    } else {
      setMyAllLogs([]);
    }
  };

  const loadAnnouncements = async () => {
    const { data } = await supabase.from('announcements').select('*').order('created_at', { ascending: false }).limit(3);
    setAnnouncements(data || []);
  };

  const loadFlaggedIssues = async () => {
    const { data } = await supabase.from('flagged_issues').select('*').order('created_at', { ascending: false });
    setFlaggedIssues(data || []);
  };

  const loadMyTasks = async () => {
    const { data } = await supabase
      .from('tasks')
      .select('*')
      .eq('assigned_to_name', currentUser.full_name)
      .order('created_at', { ascending: false });
    setMyTasks(data || []);
  };

  const checkExistingRound = async () => {
    const { data: rounds } = await supabase
      .from('patrol_rounds')
      .select('*')
      .eq('officer_name', currentUser.full_name)
      .eq('status', 'IN_PROGRESS')
      .order('started_at', { ascending: false })
      .limit(1);

    if (rounds && rounds.length > 0) {
      setActiveRound(rounds[0]);
      loadRoundDetails(rounds[0]);
    }
  };

  const loadRoundDetails = async (roundObj) => {
    const { data: cps } = await supabase.from('checkpoints').select('*').eq('land', roundObj.land).order('sequence_order');
    setCheckpoints(cps || []);
    const { data: rLogs } = await supabase.from('patrol_logs').select('*').eq('round_id', roundObj.id).order('scanned_at', { ascending: true });
    setLogs(rLogs || []);
  };

  const handleStartPatrol = async (e) => {
    e.preventDefault();
    const { data, error } = await supabase
      .from('patrol_rounds')
      .insert({ officer_name: currentUser.full_name, shift, land, status: 'IN_PROGRESS', started_at: new Date().toISOString() })
      .select()
      .single();

    if (error) alert('Error starting round: ' + error.message);
    else {
      setActiveRound(data);
      setView('scan');
      loadRoundDetails(data);
      loadMyRoundsHistory();
    }
  };

  const handleCompleteRound = async () => {
    if (!window.confirm('Finish this patrol round? Total duration will be recorded.')) return;
    await supabase.from('patrol_rounds').update({ status: 'COMPLETED', ended_at: new Date().toISOString() }).eq('id', activeRound.id);
    setActiveRound(null);
    setLogs([]);
    loadMyRoundsHistory();
    setView('history');
  };

  const openTaskCount = myTasks.filter((t) => t.status === 'OPEN' || t.status === 'REOPENED').length;
  const openFlagCount = flaggedIssues.filter((f) => f.status !== 'closed').length;

  return (
    <div style={{ minHeight: '100vh', background: '#f1f5f9', paddingBottom: '24px' }}>
      <header style={{ background: '#0f172a', color: 'white', padding: '14px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Shield size={24} color="#38bdf8" />
          <div>
            <h1 style={{ fontSize: '16px', fontWeight: 'bold' }}>👮 {currentUser.full_name}</h1>
            <p style={{ fontSize: '12px', color: '#94a3b8' }}>{activeRound ? `${activeRound.land} • ${activeRound.shift}` : 'Select Shift & Land'}</p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {activeRound && (
            <button onClick={handleCompleteRound} style={{ background: '#16a34a', color: 'white', border: 'none', padding: '8px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' }}>
              Finish Round
            </button>
          )}
          <button onClick={() => setShowChangePwd(!showChangePwd)} style={{ background: '#334155', color: 'white', border: 'none', padding: '8px 10px', borderRadius: '8px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' }}>
            {showChangePwd ? 'Close' : 'Change Password'}
          </button>
          <button onClick={onLogout} style={{ background: '#dc2626', color: 'white', border: 'none', padding: '8px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' }}>
            Logout
          </button>
        </div>
      </header>

      {showChangePwd && <ChangePasswordCard currentUser={currentUser} onClose={() => setShowChangePwd(false)} />}

      {/* Officer Announcements (Text + Video + Audio) */}
      {announcements.length > 0 && (
        <div style={{ maxWidth: '520px', margin: '14px auto 0', padding: '0 16px' }}>
          {announcements.map((ann) => (
            <div key={ann.id} style={{ background: '#fffbeb', border: '1px solid #f59e0b', borderLeft: '5px solid #d97706', borderRadius: '10px', padding: '12px 14px', marginBottom: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px', color: '#92400e', fontWeight: 'bold', fontSize: '14px' }}>
                <Megaphone size={16} /> {ann.title}
              </div>
              <p style={{ fontSize: '13px', color: '#78350f', margin: '0 0 8px' }}>{ann.message}</p>
              {ann.audio_url && (
                <audio controls src={ann.audio_url} style={{ width: '100%', marginBottom: '8px' }} />
              )}
              {ann.video_url && (
                <video
                  controls
                  playsInline
                  preload="metadata"
                  style={{ width: '100%', maxHeight: '260px', borderRadius: '8px', background: 'black' }}
                >
                  <source src={ann.video_url} type="video/mp4" />
                  <source src={ann.video_url} type="video/webm" />
                </video>
              )}
              <p style={{ fontSize: '11px', color: '#b45309', marginTop: '6px' }}>
                Posted by {ann.created_by || 'Admin'} • {new Date(ann.created_at).toLocaleString('en-IN', { hour12: true })}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Officer Tab Switcher */}
      <div style={{ display: 'flex', gap: '6px', maxWidth: '600px', margin: '12px auto 0', padding: '0 16px', flexWrap: 'wrap' }}>
        <button
          onClick={() => setView('scan')}
          style={{ flex: 1, minWidth: '80px', padding: '10px 6px', borderRadius: '8px', border: 'none', fontWeight: 'bold', fontSize: '12px', cursor: 'pointer', background: view === 'scan' ? '#0f172a' : 'white', color: view === 'scan' ? 'white' : '#334155', boxShadow: '0 1px 4px rgba(0,0,0,0.1)' }}
        >
          {activeRound ? 'QR Scanner' : 'Start Duty'}
        </button>
        {activeRound && (
          <button
            onClick={() => setView('map')}
            style={{ flex: 1, minWidth: '80px', padding: '10px 6px', borderRadius: '8px', border: 'none', fontWeight: 'bold', fontSize: '12px', cursor: 'pointer', background: view === 'map' ? '#0f172a' : 'white', color: view === 'map' ? 'white' : '#334155', boxShadow: '0 1px 4px rgba(0,0,0,0.1)' }}
          >
            {activeRound.land} Map
          </button>
        )}
        <button
          onClick={() => { setView('history'); loadMyRoundsHistory(); }}
          style={{ flex: 1, minWidth: '95px', padding: '10px 6px', borderRadius: '8px', border: 'none', fontWeight: 'bold', fontSize: '12px', cursor: 'pointer', background: view === 'history' ? '#0f172a' : 'white', color: view === 'history' ? 'white' : '#334155', boxShadow: '0 1px 4px rgba(0,0,0,0.1)' }}
        >
          Rounds History
        </button>
        <button
          onClick={() => { setView('flag'); loadFlaggedIssues(); }}
          style={{ flex: 1, minWidth: '85px', padding: '10px 6px', borderRadius: '8px', border: 'none', fontWeight: 'bold', fontSize: '12px', cursor: 'pointer', background: view === 'flag' ? '#eab308' : 'white', color: view === 'flag' ? '#0f172a' : '#854d0e', boxShadow: '0 1px 4px rgba(0,0,0,0.1)' }}
        >
          Flag Issue {openFlagCount > 0 && `(${openFlagCount})`}
        </button>
        <button
          onClick={() => { setView('tasks'); loadMyTasks(); }}
          style={{ flex: 1, minWidth: '70px', padding: '10px 6px', borderRadius: '8px', border: 'none', fontWeight: 'bold', fontSize: '12px', cursor: 'pointer', background: view === 'tasks' ? '#0f172a' : 'white', color: view === 'tasks' ? 'white' : '#334155', boxShadow: '0 1px 4px rgba(0,0,0,0.1)' }}
        >
          Tasks {openTaskCount > 0 && `(${openTaskCount})`}
        </button>
      </div>

      {view === 'history' ? (
        <OfficerRoundsHistoryTab
          rounds={myRounds}
          allLogs={myAllLogs}
          checkpoints={allCheckpoints}
          onRefresh={loadMyRoundsHistory}
        />
      ) : view === 'flag' ? (
        <FlagIssueTab
          currentUser={currentUser}
          deviceLoc={deviceLoc}
          flaggedIssues={flaggedIssues}
          onRefresh={loadFlaggedIssues}
        />
      ) : view === 'tasks' ? (
        <OfficerTasksTab tasks={myTasks} onRefresh={loadMyTasks} />
      ) : !activeRound ? (
        <div style={{ maxWidth: '440px', margin: '20px auto', padding: '0 16px' }}>
          <div style={{ background: 'white', padding: '24px', borderRadius: '12px', boxShadow: '0 2px 12px rgba(0,0,0,0.08)' }}>
            <h2 style={{ fontSize: '19px', marginBottom: '16px' }}>Start Patrol Duty</h2>
            <form onSubmit={handleStartPatrol} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={labelStyle}>Officer Name (Auto-filled)</label>
                <input type="text" value={currentUser.full_name} disabled style={{ ...inputStyle, background: '#e2e8f0', fontWeight: 'bold' }} />
              </div>
              <div>
                <label style={labelStyle}>Select Shift</label>
                <select value={shift} onChange={(e) => setShift(e.target.value)} style={inputStyle}>
                  <option value="A Shift">A Shift</option>
                  <option value="B Shift">B Shift</option>
                  <option value="C Shift">C Shift</option>
                </select>
              </div>
              <div>
                <label style={labelStyle}>Select Land</label>
                <select value={land} onChange={(e) => setLand(e.target.value)} style={inputStyle}>
                  <option value="MainLand">MainLand</option>
                  <option value="EastLand">EastLand</option>
                  <option value="WestLand">WestLand</option>
                </select>
              </div>
              <button type="submit" style={{ ...primaryBtnStyle, background: '#16a34a', marginTop: '6px' }}>
                <Play size={16} /> Start Patrol
              </button>
            </form>
          </div>
        </div>
      ) : view === 'scan' ? (
        <LivePatrolScanner currentUser={currentUser} activeRound={activeRound} checkpoints={checkpoints} logs={logs} onUpdated={() => { loadRoundDetails(activeRound); loadMyRoundsHistory(); }} />
      ) : (
        <OfficerLandMapView activeRound={activeRound} checkpoints={checkpoints} logs={logs} deviceLoc={deviceLoc} flaggedIssues={flaggedIssues} />
      )}
    </div>
  );
}

// ==========================================
// 3B. OFFICER ROUNDS HISTORY TAB (Own Rounds Only)
// ==========================================
function OfficerRoundsHistoryTab({ rounds, allLogs, checkpoints, onRefresh }) {
  const [selectedDate, setSelectedDate] = useState(getLocalDateKey(new Date()));

  const last3Dates = [0, 1, 2].map((offset) => {
    const d = new Date();
    d.setDate(d.getDate() - offset);
    const key = getLocalDateKey(d);
    const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    return { key, label: offset === 0 ? `Today (${label})` : offset === 1 ? `Yesterday (${label})` : label };
  });

  const roundsForDate = rounds.filter((r) => getLocalDateKey(r.started_at) === selectedDate);

  return (
    <div style={{ maxWidth: '720px', margin: '18px auto', padding: '0 16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
        <div>
          <h2 style={{ fontSize: '18px', color: '#0f172a' }}>My Rounds History (Last 3 Days)</h2>
          <p style={{ fontSize: '12px', color: '#64748b' }}>View your own completed & ongoing patrol updates</p>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <select
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', background: 'white', fontWeight: '600', fontSize: '13px' }}
          >
            {last3Dates.map((d) => (
              <option key={d.key} value={d.key}>{d.label}</option>
            ))}
          </select>
          <button onClick={onRefresh} style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px' }}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {roundsForDate.length === 0 ? (
        <div style={{ background: 'white', padding: '32px', borderRadius: '12px', textAlign: 'center', color: '#64748b', boxShadow: '0 2px 8px rgba(0,0,0,0.05)' }}>
          No patrol rounds recorded by you on this date.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {roundsForDate.map((round) => {
            const rLogs = allLogs.filter((l) => l.round_id === round.id);
            const startTimeStr = new Date(round.started_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
            const endTimeStr = round.ended_at ? new Date(round.ended_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }) : 'In Progress';
            const durationStr = formatDuration(round.started_at, round.ended_at);

            return (
              <div key={round.id} style={{ background: 'white', borderRadius: '12px', padding: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.06)', borderLeft: `5px solid ${round.status === 'COMPLETED' ? '#16a34a' : '#2563eb'}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px', marginBottom: '10px' }}>
                  <div>
                    <h3 style={{ fontSize: '16px', color: '#0f172a' }}>
                      {round.shift} • {round.land}
                    </h3>
                    <p style={{ fontSize: '12px', color: '#475569', marginTop: '4px' }}>
                      <strong>Started:</strong> {startTimeStr} &nbsp;|&nbsp;
                      <strong>Ended:</strong> {endTimeStr} &nbsp;|&nbsp;
                      <strong>Duration:</strong> <span style={{ color: '#2563eb', fontWeight: 'bold' }}>{durationStr}</span>
                    </p>
                  </div>
                  <span style={{
                    padding: '4px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: 'bold',
                    background: round.status === 'COMPLETED' ? '#dcfce7' : '#dbeafe',
                    color: round.status === 'COMPLETED' ? '#166534' : '#1e40af'
                  }}>
                    {round.status} ({rLogs.length} Scans)
                  </span>
                </div>

                {rLogs.length === 0 ? (
                  <p style={{ fontSize: '12px', color: '#94a3b8' }}>No checkpoints scanned in this round.</p>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                      <thead>
                        <tr style={{ background: '#f8fafc', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                          <th style={{ padding: '7px 8px' }}>Scan Time</th>
                          <th style={{ padding: '7px 8px' }}>Checkpoint</th>
                          <th style={{ padding: '7px 8px' }}>Remarks</th>
                          <th style={{ padding: '7px 8px' }}>Proof</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rLogs.map((log) => {
                          const cp = checkpoints.find((c) => c.id === log.checkpoint_id);
                          return (
                            <tr key={log.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                              <td style={{ padding: '7px 8px', whiteSpace: 'nowrap', fontWeight: '600' }}>
                                {new Date(log.scanned_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}
                              </td>
                              <td style={{ padding: '7px 8px' }}>{cp ? `${cp.checkpoint_code} - ${cp.name}` : 'Unknown'}</td>
                              <td style={{ padding: '7px 8px', color: '#334155' }}>{log.remarks}</td>
                              <td style={{ padding: '7px 8px' }}>
                                {log.photo_url && (
                                  <a href={log.photo_url} target="_blank" rel="noreferrer" style={{ color: '#2563eb', fontWeight: '600', textDecoration: 'underline', marginRight: '8px' }}>
                                    Photo
                                  </a>
                                )}
                                {log.video_url && (
                                  <a href={log.video_url} target="_blank" rel="noreferrer" style={{ color: '#dc2626', fontWeight: '600', textDecoration: 'underline' }}>
                                    Video
                                  </a>
                                )}
                                {!log.photo_url && !log.video_url && '-'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ==========================================
// 4. QR SCANNER + PHOTO / 15s VIDEO + MY LOGS DELETE
// ==========================================
function LivePatrolScanner({ currentUser, activeRound, checkpoints, logs, onUpdated }) {
  const [scannedCode, setScannedCode] = useState('');
  const [remarks, setRemarks] = useState('');
  const [coords, setCoords] = useState(null);
  const [capturedBlob, setCapturedBlob] = useState(null);
  const [capturedType, setCapturedType] = useState('image');
  const [capturedPreview, setCapturedPreview] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [scannerActive, setScannerActive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [loading, setLoading] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const qrRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        setCoords({ latitude, longitude });
        await supabase.from('officer_locations').insert({ round_id: activeRound.id, latitude, longitude });
      },
      (err) => console.warn('GPS:', err.message),
      { enableHighAccuracy: true, maximumAge: 10000 }
    );
    return () => {
      navigator.geolocation.clearWatch(watchId);
      stopQrScanner();
      stopLiveCamera();
      clearInterval(timerRef.current);
    };
  }, [activeRound]);

  const startQrScanner = () => {
    setScannerActive(true);
    setTimeout(() => {
      const html5QrCode = new Html5Qrcode('qr-reader');
      qrRef.current = html5QrCode;
      html5QrCode
        .start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            const code = decodedText.trim().toUpperCase();
            stopQrScanner();
            setScannedCode(code);
            startLiveCamera();
          },
          () => {}
        )
        .catch((err) => {
          console.warn('QR Back Camera Error:', err);
          setScannerActive(false);
        });
    }, 100);
  };

  const stopQrScanner = () => {
    if (qrRef.current) {
      if (qrRef.current.isScanning) {
        qrRef.current.stop().then(() => {
          qrRef.current.clear();
          qrRef.current = null;
        }).catch(() => {
          qrRef.current = null;
        });
      } else {
        qrRef.current = null;
      }
    }
    setScannerActive(false);
  };

  const startLiveCamera = async () => {
    try {
      setCapturedBlob(null);
      setCapturedPreview('');
      setCapturedType('image');
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: true });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => { if (videoRef.current) videoRef.current.srcObject = stream; }, 100);
    } catch (err) {
      alert('Camera Access Error: Please allow camera and microphone permissions. (' + err.message + ')');
    }
  };

  const stopLiveCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const captureStampedPhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const bannerHeight = 95;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.fillRect(0, canvas.height - bannerHeight, canvas.width, bannerHeight);

    const nowStr = new Date().toLocaleString('en-IN', { hour12: true });
    const gpsStr = coords ? `GPS: ${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}` : 'GPS: Location Locked via Site';

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(`GUARD PATROL PROOF • ${activeRound.land} (${scannedCode})`, 14, canvas.height - 68);
    ctx.fillStyle = '#ffffff';
    ctx.font = '14px sans-serif';
    ctx.fillText(`Officer: ${currentUser.full_name} | Shift: ${activeRound.shift}`, 14, canvas.height - 44);
    ctx.fillText(`Time: ${nowStr} | ${gpsStr}`, 14, canvas.height - 20);

    canvas.toBlob((blob) => {
      setCapturedBlob(blob);
      setCapturedType('image');
      setCapturedPreview(URL.createObjectURL(blob));
      stopLiveCamera();
    }, 'image/jpeg', 0.88);
  };

  const startVideoRecording = () => {
    if (!streamRef.current) return;
    chunksRef.current = [];
    const mr = new MediaRecorder(streamRef.current, { mimeType: 'video/webm' });
    mediaRecorderRef.current = mr;

    mr.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    mr.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: 'video/webm' });
      setCapturedBlob(blob);
      setCapturedType('video');
      setCapturedPreview(URL.createObjectURL(blob));
      stopLiveCamera();
      clearInterval(timerRef.current);
      setRecording(false);
      setRecordSec(0);
    };

    mr.start();
    setRecording(true);
    setRecordSec(0);
    timerRef.current = setInterval(() => {
      setRecordSec((prev) => {
        if (prev >= 14) {
          stopVideoRecording();
          return 15;
        }
        return prev + 1;
      });
    }, 1000);
  };

  const stopVideoRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    clearInterval(timerRef.current);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const targetCp = checkpoints.find((c) => c.checkpoint_code === scannedCode);
    if (!targetCp) return alert(`Checkpoint ${scannedCode} does not belong to ${activeRound.land}.`);

    const existingScansCount = logs.filter((l) => l.checkpoint_id === targetCp.id).length;
    if (existingScansCount >= 5) {
      return alert(`Maximum limit reached. ${scannedCode} already has 5 updates in this round.`);
    }

    if (!capturedBlob) return alert('Please capture a live photo or 15s video first.');

    setLoading(true);
    try {
      const ext = capturedType === 'video' ? 'webm' : 'jpg';
      const fileName = `${activeRound.id}_${scannedCode}_${existingScansCount + 1}_${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('patrol-photos')
        .upload(fileName, capturedBlob, { contentType: capturedType === 'video' ? 'video/webm' : 'image/jpeg' });
      if (upErr) throw upErr;

      const { data: urlData } = supabase.storage.from('patrol-photos').getPublicUrl(fileName);
      const lat = coords ? coords.latitude : targetCp.latitude;
      const lng = coords ? coords.longitude : targetCp.longitude;

      const payload = {
        round_id: activeRound.id,
        checkpoint_id: targetCp.id,
        scanned_lat: lat,
        scanned_lng: lng,
        remarks,
        photo_url: capturedType === 'image' ? urlData.publicUrl : null,
        video_url: capturedType === 'video' ? urlData.publicUrl : null,
      };

      const { error: logErr } = await supabase.from('patrol_logs').insert(payload);
      if (logErr) throw logErr;

      alert(`${scannedCode} Update #${existingScansCount + 1}/5 submitted successfully.`);
      setScannedCode('');
      setRemarks('');
      setCapturedBlob(null);
      setCapturedPreview('');
      onUpdated();
    } catch (err) {
      alert('Error: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteMyLog = async (logId) => {
    if (!window.confirm('Are you sure you want to delete this log?')) return;
    const { error } = await supabase.from('patrol_logs').delete().eq('id', logId);
    if (error) alert('Delete Error: ' + error.message);
    else {
      alert('Log deleted successfully.');
      onUpdated();
    }
  };

  return (
    <div style={{ maxWidth: '480px', margin: '20px auto', padding: '0 16px' }}>
      <div style={{ background: 'white', padding: '20px', borderRadius: '12px', boxShadow: '0 2px 10px rgba(0,0,0,0.08)' }}>
        <h2 style={{ fontSize: '18px', marginBottom: '4px' }}>{activeRound.land} Checkpoints</h2>
        <p style={{ fontSize: '12px', color: '#64748b', marginBottom: '14px' }}>
          GPS: {coords ? `Active (${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)})` : 'Acquiring GPS...'}
        </p>

        {!scannedCode ? (
          <div style={{ textAlign: 'center' }}>
            {!scannerActive ? (
              <button type="button" onClick={startQrScanner} style={{ ...primaryBtnStyle, background: '#2563eb' }}>
                <QrCode size={18} /> Start QR Scanner
              </button>
            ) : (
              <div>
                <div id="qr-reader" style={{ borderRadius: '8px', overflow: 'hidden', marginBottom: '10px' }} />
                <button type="button" onClick={stopQrScanner} style={{ ...primaryBtnStyle, background: '#dc2626' }}>
                  Stop Scanner
                </button>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ background: '#dcfce7', color: '#166534', padding: '10px 14px', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>Checkpoint: {scannedCode}</strong>
              <button type="button" onClick={() => { stopVideoRecording(); stopLiveCamera(); setScannedCode(''); }} style={{ background: 'none', border: 'none', color: '#166534', textDecoration: 'underline', cursor: 'pointer' }}>
                Cancel
              </button>
            </div>

            <div>
              <label style={labelStyle}>1. Live Camera Proof (Photo or Max 15s Video)</label>
              {cameraActive && (
                <div style={{ textAlign: 'center' }}>
                  <video ref={videoRef} autoPlay playsInline muted style={{ width: '100%', borderRadius: '8px', background: 'black' }} />
                  <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                    {!recording ? (
                      <>
                        <button type="button" onClick={captureStampedPhoto} style={{ ...primaryBtnStyle, background: '#16a34a', fontSize: '13px', padding: '10px' }}>
                          <Camera size={16} /> Photo
                        </button>
                        <button type="button" onClick={startVideoRecording} style={{ ...primaryBtnStyle, background: '#dc2626', fontSize: '13px', padding: '10px' }}>
                          <Video size={16} /> Rec 15s Video
                        </button>
                      </>
                    ) : (
                      <button type="button" onClick={stopVideoRecording} style={{ ...primaryBtnStyle, background: '#dc2626' }}>
                        <Square size={16} /> Stop ({recordSec}/15s)
                      </button>
                    )}
                  </div>
                </div>
              )}
              {capturedPreview && (
                <div style={{ textAlign: 'center' }}>
                  {capturedType === 'video' ? (
                    <video src={capturedPreview} controls style={{ width: '100%', borderRadius: '8px', border: '2px solid #16a34a' }} />
                  ) : (
                    <img src={capturedPreview} alt="Stamped Capture" style={{ width: '100%', borderRadius: '8px', border: '2px solid #16a34a' }} />
                  )}
                  <button type="button" onClick={startLiveCamera} style={{ marginTop: '8px', background: '#475569', color: 'white', border: 'none', padding: '6px 12px', borderRadius: '6px', fontSize: '12px', cursor: 'pointer' }}>
                    Retake Photo / Video
                  </button>
                </div>
              )}
              <canvas ref={canvasRef} style={{ display: 'none' }} />
            </div>

            <div>
              <label style={labelStyle}>2. Area Observation / Remarks</label>
              <textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Enter security remarks..." required style={inputStyle} />
            </div>

            <button type="submit" disabled={loading || !capturedBlob} style={{ ...primaryBtnStyle, opacity: !capturedBlob ? 0.5 : 1 }}>
              {loading ? 'Saving Live Proof...' : 'Submit Checkpoint Report'}
            </button>
          </form>
        )}
      </div>

      {/* Checkpoint Progress */}
      <div style={{ background: 'white', padding: '16px', borderRadius: '12px', marginTop: '16px', boxShadow: '0 2px 10px rgba(0,0,0,0.08)' }}>
        <h3 style={{ fontSize: '15px', marginBottom: '10px' }}>{activeRound.land} Progress ({logs.length} total scans)</h3>
        {checkpoints.map((cp) => {
          const count = logs.filter((l) => l.checkpoint_id === cp.id).length;
          return (
            <div key={cp.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f1f5f9', fontSize: '14px' }}>
              <span><strong>{cp.checkpoint_code}</strong> - {cp.name}</span>
              {count > 0 ? (
                <span style={{ color: '#16a34a', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: '600' }}>
                  <CheckCircle size={16} /> {count}/5 Done
                </span>
              ) : (
                <span style={{ color: '#dc2626', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Clock size={16} /> Pending
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* My Submitted Logs + Delete Wrong Log */}
      {logs.length > 0 && (
        <div style={{ background: 'white', padding: '16px', borderRadius: '12px', marginTop: '16px', boxShadow: '0 2px 10px rgba(0,0,0,0.08)' }}>
          <h3 style={{ fontSize: '15px', marginBottom: '10px', color: '#0f172a' }}>My Submitted Logs ({logs.length})</h3>
          {logs.map((log) => {
            const cp = checkpoints.find((c) => c.id === log.checkpoint_id);
            return (
              <div key={log.id} style={{ borderBottom: '1px solid #f1f5f9', padding: '10px 0', fontSize: '13px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{cp ? `${cp.checkpoint_code} - ${cp.name}` : 'Unknown'}</strong>
                  <button
                    onClick={() => handleDeleteMyLog(log.id)}
                    style={{ background: '#fee2e2', color: '#dc2626', border: 'none', padding: '4px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    <Trash2 size={12} /> Delete
                  </button>
                </div>
                <p style={{ color: '#64748b', fontSize: '11px', margin: '2px 0' }}>
                  {new Date(log.scanned_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}
                </p>
                <p style={{ color: '#334155', margin: '2px 0' }}>{log.remarks}</p>
                {log.photo_url && <img src={log.photo_url} alt="Proof" style={{ width: '100px', borderRadius: '6px', marginTop: '4px' }} />}
                {log.video_url && <video src={log.video_url} controls style={{ width: '100%', maxHeight: '160px', borderRadius: '6px', marginTop: '4px' }} />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ==========================================
// 5. QR GENERATOR WITH INDIVIDUAL PNG DOWNLOAD
// ==========================================
function QRGeneratorView({ checkpoints }) {
  const [landFilter, setLandFilter] = useState('ALL');
  const filtered = landFilter === 'ALL' ? checkpoints : checkpoints.filter((c) => c.land === landFilter);

  const downloadQR = (code, name) => {
    const canvas = document.getElementById(`qr-canvas-${code}`);
    if (!canvas) return;
    const pngUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = pngUrl;
    link.download = `${code}_${name.replace(/\s+/g, '_')}_QR.png`;
    link.click();
  };

  return (
    <div style={{ maxWidth: '960px', margin: '20px auto', padding: '0 16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
        <h2>Checkpoint QR Codes</h2>
        <div style={{ display: 'flex', gap: '8px' }}>
          <select value={landFilter} onChange={(e) => setLandFilter(e.target.value)} style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
            <option value="ALL">All Lands</option>
            <option value="MainLand">MainLand</option>
            <option value="EastLand">EastLand</option>
            <option value="WestLand">WestLand</option>
          </select>
          <button onClick={() => window.print()} style={{ background: '#0f172a', color: 'white', border: 'none', padding: '8px 16px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}>
            Print QRs
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '16px' }}>
        {filtered.map((cp) => (
          <div key={cp.id} style={{ background: 'white', padding: '18px', borderRadius: '10px', textAlign: 'center', border: '1px solid #cbd5e1' }}>
            <span style={{ fontSize: '11px', background: '#e0f2fe', color: '#0369a1', padding: '3px 8px', borderRadius: '999px', fontWeight: 'bold' }}>{cp.land}</span>
            <h3 style={{ fontSize: '18px', margin: '6px 0 2px' }}>{cp.checkpoint_code}</h3>
            <p style={{ fontSize: '13px', color: '#475569', marginBottom: '12px' }}>{cp.name}</p>
            <QRCodeCanvas id={`qr-canvas-${cp.checkpoint_code}`} value={cp.checkpoint_code} size={150} includeMargin={true} />
            <div style={{ marginTop: '10px' }}>
              <button
                onClick={() => downloadQR(cp.checkpoint_code, cp.name)}
                style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', padding: '6px 12px', borderRadius: '6px', fontSize: '12px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: '600' }}
              >
                <Download size={14} /> Download PNG
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ==========================================
// 6. OFFICER LAND-ONLY MAP (WITH OPEN YELLOW ! FLAGGED ISSUES)
// ==========================================
function OfficerLandMapView({ activeRound, checkpoints, logs, deviceLoc, flaggedIssues }) {
  const center = deviceLoc
    ? [deviceLoc.lat, deviceLoc.lng]
    : checkpoints.length > 0
      ? [checkpoints[0].latitude, checkpoints[0].longitude]
      : [13.2150, 80.3203];

  const openFlags = (flaggedIssues || []).filter((f) => f.status !== 'closed');

  return (
    <div style={{ maxWidth: '600px', margin: '12px auto', padding: '0 16px' }}>
      <div style={{ background: 'white', borderRadius: '12px', overflow: 'hidden', boxShadow: '0 2px 10px rgba(0,0,0,0.08)' }}>
        <div style={{ padding: '10px 14px', background: '#e0f2fe', color: '#0369a1', fontWeight: 'bold', fontSize: '14px' }}>
          {activeRound.land} Map ({logs.length} scans) • Red=Pending, Green=Done, Yellow(!)=Flagged
        </div>
        <div style={{ height: '65vh', width: '100%' }}>
          <MapContainer center={center} zoom={17} style={{ height: '100%', width: '100%' }}>
            <TileLayer attribution='&copy; OpenStreetMap' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />

            {deviceLoc && (
              <Marker position={[deviceLoc.lat, deviceLoc.lng]} icon={deviceIcon}>
                <Popup>
                  <strong>Your Current Device Location</strong>
                  <p style={{ fontSize: '12px', margin: '4px 0 0' }}>{deviceLoc.lat.toFixed(5)}, {deviceLoc.lng.toFixed(5)}</p>
                </Popup>
              </Marker>
            )}

            {checkpoints.map((cp) => {
              const cpLogs = logs.filter((l) => l.checkpoint_id === cp.id);
              const isVisited = cpLogs.length > 0;
              return (
                <Marker key={cp.id} position={[cp.latitude, cp.longitude]} icon={isVisited ? visitedIcon : pendingIcon}>
                  <Popup>
                    <div style={{ minWidth: '170px', maxHeight: '200px', overflowY: 'auto' }}>
                      <h4 style={{ margin: '0 0 4px' }}>{cp.checkpoint_code}: {cp.name}</h4>
                      <p style={{ fontSize: '12px', margin: 0 }}>
                        Status: <strong style={{ color: isVisited ? 'green' : 'red' }}>
                          {isVisited ? `VISITED (${cpLogs.length}/5)` : 'PENDING'}
                        </strong>
                      </p>
                      {cpLogs.map((log, idx) => (
                        <div key={log.id} style={{ borderTop: '1px solid #e2e8f0', marginTop: '4px', paddingTop: '4px' }}>
                          <p style={{ fontSize: '11px', margin: 0 }}>
                            <strong>#{idx + 1}:</strong> {new Date(log.scanned_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}
                          </p>
                          <p style={{ fontSize: '11px', margin: '2px 0' }}>{log.remarks}</p>
                        </div>
                      ))}
                    </div>
                  </Popup>
                </Marker>
              );
            })}

            {openFlags.map((f) => (
              <Marker key={`o-flag-${f.id}`} position={[f.latitude, f.longitude]} icon={flagIcon}>
                <Popup>
                  <div style={{ minWidth: '200px', maxHeight: '240px', overflowY: 'auto' }}>
                    <span style={{ fontSize: '11px', background: '#fef08a', color: '#854d0e', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold' }}>FLAGGED ISSUE</span>
                    <h4 style={{ margin: '6px 0 4px' }}>{f.title}</h4>
                    <p style={{ fontSize: '12px', margin: '0 0 6px' }}>{f.details}</p>
                    {f.media_url && (f.media_type === 'video' ? (
                      <video src={f.media_url} controls style={{ width: '100%', borderRadius: '6px' }} />
                    ) : (
                      <img src={f.media_url} alt="Flagged" style={{ width: '100%', borderRadius: '6px' }} />
                    ))}
                    <p style={{ fontSize: '11px', color: '#64748b', marginTop: '6px' }}>By {f.created_by_name} • Go to Flag Issue tab to upload After Photo & close.</p>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      </div>
    </div>
  );
}

// ==========================================
// 7. CHANGE PASSWORD CARD
// ==========================================
function ChangePasswordCard({ currentUser, onClose }) {
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [saving, setSaving] = useState(false);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPwd !== confirmPwd) return alert('New Password and Confirm New Password do not match.');
    if (newPwd.length < 4) return alert('New Password must be at least 4 characters.');

    setSaving(true);
    const { data: user, error: fetchErr } = await supabase.from('app_users').select('id, password').eq('id', currentUser.id).single();
    if (fetchErr || !user || user.password !== oldPwd) {
      setSaving(false);
      return alert('Old Password is incorrect.');
    }

    const { error: upErr } = await supabase.from('app_users').update({ password: newPwd, reset_requested: false }).eq('id', currentUser.id);
    setSaving(false);
    if (upErr) alert('Error updating password: ' + upErr.message);
    else {
      alert('Password changed successfully.');
      onClose();
    }
  };

  return (
    <div style={{ maxWidth: '440px', margin: '14px auto', padding: '0 16px' }}>
      <div style={{ background: 'white', padding: '20px', borderRadius: '12px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', border: '1px solid #cbd5e1' }}>
        <h3 style={{ fontSize: '16px', marginBottom: '12px', color: '#0f172a' }}>Change Password</h3>
        <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div>
            <label style={labelStyle}>Old Password</label>
            <input type="password" required value={oldPwd} onChange={(e) => setOldPwd(e.target.value)} style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>New Password</label>
            <input type="password" required value={newPwd} onChange={(e) => setNewPwd(e.target.value)} style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>Confirm New Password</label>
            <input type="password" required value={confirmPwd} onChange={(e) => setConfirmPwd(e.target.value)} style={inputStyle} />
          </div>
          <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
            <button type="submit" disabled={saving} style={{ ...primaryBtnStyle, padding: '10px', fontSize: '14px' }}>{saving ? 'Updating...' : 'Update Password'}</button>
            <button type="button" onClick={onClose} style={{ padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#f8fafc', cursor: 'pointer', fontWeight: '600' }}>Cancel</button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ==========================================
// 8. ADMIN ANNOUNCEMENTS (WITH AUDIO RECORD & UPLOAD)
// ==========================================
function AdminAnnouncementsTab({ currentUser, announcements, onRefresh }) {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [videoFile, setVideoFile] = useState(null);
  const [audioBlob, setAudioBlob] = useState(null);
  const [audioPreview, setAudioPreview] = useState('');
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [uploading, setUploading] = useState(false);

  const audioRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  const startAudioRecord = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const mr = new MediaRecorder(stream);
      audioRecorderRef.current = mr;
      mr.ondataavailable = (e) => { if (e.data.size > 0) audioChunksRef.current.push(e.data); };
      mr.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        setAudioBlob(blob);
        setAudioPreview(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      mr.start();
      setIsRecordingAudio(true);
    } catch (err) {
      alert('Microphone permission error: ' + err.message);
    }
  };

  const stopAudioRecord = () => {
    if (audioRecorderRef.current && audioRecorderRef.current.state !== 'inactive') {
      audioRecorderRef.current.stop();
    }
    setIsRecordingAudio(false);
  };

  const handlePublish = async (e) => {
    e.preventDefault();
    setUploading(true);
    let videoUrl = null;
    let audioUrl = null;

    try {
      if (videoFile) {
        const ext = videoFile.name.split('.').pop();
        const fileName = `ann_vid_${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from('announcements')
          .upload(fileName, videoFile, { contentType: videoFile.type || 'video/mp4', upsert: true });
        if (upErr) throw upErr;
        videoUrl = supabase.storage.from('announcements').getPublicUrl(fileName).data.publicUrl;
      }

      if (audioBlob) {
        const fileName = `ann_aud_${Date.now()}.webm`;
        const { error: audErr } = await supabase.storage
          .from('announcements')
          .upload(fileName, audioBlob, { contentType: 'audio/webm', upsert: true });
        if (audErr) throw audErr;
        audioUrl = supabase.storage.from('announcements').getPublicUrl(fileName).data.publicUrl;
      }

      const { error: insErr } = await supabase.from('announcements').insert({
        title: title.trim(),
        message: message.trim(),
        video_url: videoUrl,
        audio_url: audioUrl,
        created_by: currentUser.full_name,
      });
      if (insErr) throw insErr;

      alert('Announcement published. Officers will see it on login.');
      setTitle('');
      setMessage('');
      setVideoFile(null);
      setAudioBlob(null);
      setAudioPreview('');
      onRefresh();
    } catch (err) {
      alert('Error publishing announcement: ' + err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this announcement?')) return;
    await supabase.from('announcements').delete().eq('id', id);
    onRefresh();
  };

  return (
    <div style={{ maxWidth: '800px', margin: '24px auto', padding: '0 16px' }}>
      <div style={{ background: 'white', padding: '20px', borderRadius: '12px', boxShadow: '0 2px 10px rgba(0,0,0,0.06)', marginBottom: '20px' }}>
        <h2 style={{ fontSize: '19px', marginBottom: '14px', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Megaphone size={20} color="#2563eb" /> Post New Announcement
        </h2>
        <form onSubmit={handlePublish} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div>
            <label style={labelStyle}>Announcement Title</label>
            <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex: Shift Timing Update / Safety Briefing" style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>Message</label>
            <textarea rows={3} required value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Type announcement details for officers..." style={inputStyle} />
          </div>

          <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
            <label style={labelStyle}>Record Voice / Audio Announcement (Optional)</label>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              {!isRecordingAudio ? (
                <button type="button" onClick={startAudioRecord} style={{ padding: '8px 14px', borderRadius: '8px', border: 'none', background: '#0f172a', color: 'white', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Mic size={16} /> Record Audio
                </button>
              ) : (
                <button type="button" onClick={stopAudioRecord} style={{ padding: '8px 14px', borderRadius: '8px', border: 'none', background: '#dc2626', color: 'white', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Square size={16} /> Stop Recording
                </button>
              )}
              {audioPreview && (
                <button type="button" onClick={() => { setAudioBlob(null); setAudioPreview(''); }} style={{ background: '#fee2e2', color: '#dc2626', border: 'none', padding: '6px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: '600' }}>
                  Remove Audio
                </button>
              )}
            </div>
            {audioPreview && <audio controls src={audioPreview} style={{ width: '100%', marginTop: '8px' }} />}
          </div>

          <div>
            <label style={labelStyle}>Upload Video (Optional — MP4 / WebM)</label>
            <input type="file" accept="video/*" onChange={(e) => setVideoFile(e.target.files[0] || null)} style={{ fontSize: '13px' }} />
          </div>
          <button type="submit" disabled={uploading} style={{ ...primaryBtnStyle, background: '#2563eb' }}>
            {uploading ? 'Publishing...' : 'Publish Announcement'}
          </button>
        </form>
      </div>

      <h3 style={{ fontSize: '16px', marginBottom: '12px', color: '#0f172a' }}>Published Announcements ({announcements.length})</h3>
      {announcements.length === 0 ? (
        <div style={{ background: 'white', padding: '24px', borderRadius: '12px', textAlign: 'center', color: '#64748b' }}>No announcements posted yet.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {announcements.map((ann) => (
            <div key={ann.id} style={{ background: 'white', padding: '16px', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.05)', borderLeft: '4px solid #f59e0b' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                <div>
                  <h4 style={{ fontSize: '15px', color: '#0f172a' }}>{ann.title}</h4>
                  <p style={{ fontSize: '13px', color: '#475569', marginTop: '4px' }}>{ann.message}</p>
                </div>
                <button
                  onClick={() => handleDelete(ann.id)}
                  style={{ background: '#fee2e2', color: '#dc2626', border: 'none', padding: '6px 10px', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: '600' }}
                >
                  <Trash2 size={14} /> Delete
                </button>
              </div>
              {ann.audio_url && <audio controls src={ann.audio_url} style={{ width: '100%', marginTop: '8px' }} />}
              {ann.video_url && (
                <video controls playsInline preload="metadata" style={{ width: '100%', maxHeight: '260px', borderRadius: '8px', marginTop: '10px', background: 'black' }}>
                  <source src={ann.video_url} type="video/mp4" />
                  <source src={ann.video_url} type="video/webm" />
                </video>
              )}
              <p style={{ fontSize: '11px', color: '#94a3b8', marginTop: '8px' }}>
                Posted by {ann.created_by || 'Admin'} • {new Date(ann.created_at).toLocaleString('en-IN', { hour12: true })}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ==========================================
// 9. ADMIN ASSIGN TASK TAB (No Admin GPS Tracking)
// ==========================================
function AdminAssignTaskTab({ currentUser, officers, tasks, onRefresh }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [capturedBlob, setCapturedBlob] = useState(null);
  const [capturedType, setCapturedType] = useState('image');
  const [capturedPreview, setCapturedPreview] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [closingId, setClosingId] = useState(null);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  const startLiveCamera = async () => {
    try {
      setCapturedBlob(null);
      setCapturedPreview('');
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: true });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => { if (videoRef.current) videoRef.current.srcObject = stream; }, 100);
    } catch (err) {
      alert('Camera Access Error: Please allow camera permission. (' + err.message + ')');
    }
  };

  const stopLiveCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const captureLiveIssuePhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const bannerHeight = 60;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.fillRect(0, canvas.height - bannerHeight, canvas.width, bannerHeight);

    const nowStr = new Date().toLocaleString('en-IN', { hour12: true });
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(`ADMIN ISSUE REPORT • ${currentUser.full_name}`, 14, canvas.height - 34);
    ctx.fillStyle = '#ffffff';
    ctx.font = '13px sans-serif';
    ctx.fillText(`Time: ${nowStr}`, 14, canvas.height - 14);

    canvas.toBlob((blob) => {
      setCapturedBlob(blob);
      setCapturedType('image');
      setCapturedPreview(URL.createObjectURL(blob));
      stopLiveCamera();
    }, 'image/jpeg', 0.88);
  };

  const startVideoRecording = () => {
    chunksRef.current = [];
    const mr = new MediaRecorder(streamRef.current, { mimeType: 'video/webm' });
    mediaRecorderRef.current = mr;
    mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
    mr.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: 'video/webm' });
      setCapturedBlob(blob);
      setCapturedType('video');
      setCapturedPreview(URL.createObjectURL(blob));
      stopLiveCamera();
      clearInterval(timerRef.current);
      setRecording(false);
      setRecordSec(0);
    };
    mr.start();
    setRecording(true);
    setRecordSec(0);
    timerRef.current = setInterval(() => {
      setRecordSec((p) => {
        if (p >= 14) { stopVideoRecording(); return 15; }
        return p + 1;
      });
    }, 1000);
  };

  const stopVideoRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    clearInterval(timerRef.current);
  };

  const handleAssign = async (e) => {
    e.preventDefault();
    if (!assignedTo) return alert('Please select a Security Officer.');
    if (!capturedBlob) return alert('Please capture a live photo or video of the issue first.');
    const selectedOfficer = officers.find((o) => o.id === assignedTo);
    if (!selectedOfficer) return;

    setSubmitting(true);
    try {
      const ext = capturedType === 'video' ? 'webm' : 'jpg';
      const fileName = `task_before_${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('task-photos')
        .upload(fileName, capturedBlob, { contentType: capturedType === 'video' ? 'video/webm' : 'image/jpeg', upsert: true });
      if (upErr) throw upErr;
      const { data: urlData } = supabase.storage.from('task-photos').getPublicUrl(fileName);

      const { error } = await supabase.from('tasks').insert({
        title: title.trim(),
        description: description.trim(),
        assigned_to_id: selectedOfficer.id,
        assigned_to_name: selectedOfficer.full_name,
        created_by: currentUser.full_name,
        before_photo_url: urlData.publicUrl,
        latitude: null,
        longitude: null,
        status: 'OPEN',
      });
      if (error) throw error;

      alert(`Task assigned to ${selectedOfficer.full_name}.`);
      setTitle('');
      setDescription('');
      setAssignedTo('');
      setCapturedBlob(null);
      setCapturedPreview('');
      onRefresh();
    } catch (err) {
      alert('Error assigning task: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseAndDownload = async (task) => {
    if (!window.confirm(`Close "${task.title}", download Excel report, and permanently delete this task from the database?`)) {
      return;
    }

    setClosingId(task.id);
    try {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Closed Task Report');

      sheet.columns = [
        { header: 'Task Title', key: 'title', width: 22 },
        { header: 'Problem Details', key: 'desc', width: 26 },
        { header: 'Assigned By (Admin)', key: 'createdBy', width: 18 },
        { header: 'Assigned Time', key: 'createdAt', width: 20 },
        { header: 'GPS Location', key: 'gps', width: 24 },
        { header: 'Before Photo / Video', key: 'beforePhoto', width: 26 },
        { header: 'Security Officer', key: 'officer', width: 18 },
        { header: 'Officer Note', key: 'officerNote', width: 24 },
        { header: 'Updated Time', key: 'updatedAt', width: 20 },
        { header: 'Admin Reopen Note', key: 'adminNote', width: 22 },
        { header: 'After Photo / Video', key: 'afterPhoto', width: 26 },
      ];

      const headerRow = sheet.getRow(1);
      headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
      headerRow.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      headerRow.height = 28;

      const row = sheet.addRow({
        title: task.title || '-',
        desc: task.description || '-',
        createdBy: task.created_by || '-',
        createdAt: task.created_at ? new Date(task.created_at).toLocaleString('en-IN', { hour12: true }) : '-',
        gps: task.latitude && task.longitude ? `${task.latitude.toFixed(5)}, ${task.longitude.toFixed(5)}` : 'N/A',
        beforePhoto: '',
        officer: task.assigned_to_name || '-',
        officerNote: task.officer_comment || '-',
        updatedAt: task.updated_at ? new Date(task.updated_at).toLocaleString('en-IN', { hour12: true }) : '-',
        adminNote: task.admin_comment || '-',
        afterPhoto: '',
      });
      row.height = 120;
      row.alignment = { vertical: 'middle', wrapText: true };

      if (task.before_photo_url && !task.before_photo_url.endsWith('.webm')) {
        try {
          const res = await fetch(task.before_photo_url);
          if (res.ok) {
            const buffer = await res.arrayBuffer();
            const imgId = workbook.addImage({ buffer, extension: 'jpeg' });
            sheet.addImage(imgId, { tl: { col: 5, row: 1 }, ext: { width: 170, height: 145 } });
          }
        } catch {
          row.getCell('beforePhoto').value = task.before_photo_url;
        }
      } else {
        row.getCell('beforePhoto').value = task.before_photo_url || 'No media';
      }

      if (task.after_photo_url && !task.after_photo_url.endsWith('.webm')) {
        try {
          const res = await fetch(task.after_photo_url);
          if (res.ok) {
            const buffer = await res.arrayBuffer();
            const imgId = workbook.addImage({ buffer, extension: 'jpeg' });
            sheet.addImage(imgId, { tl: { col: 10, row: 1 }, ext: { width: 170, height: 145 } });
          }
        } catch {
          row.getCell('afterPhoto').value = task.after_photo_url;
        }
      } else {
        row.getCell('afterPhoto').value = task.after_photo_url || 'No after media';
      }

      const excelBuffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const safeTitle = (task.title || 'Task').replace(/[^a-zA-Z0-9]/g, '_');
      link.href = url;
      link.download = `Closed_Task_${safeTitle}_${getLocalDateKey(new Date())}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);

      const { error: delErr } = await supabase.from('tasks').delete().eq('id', task.id);
      if (delErr) throw delErr;

      alert('Excel downloaded and task record deleted from the database.');
      onRefresh();
    } catch (err) {
      alert('Error in Close & Download: ' + err.message);
    } finally {
      setClosingId(null);
    }
  };

  const handleReopenTask = async (taskId) => {
    const comment = window.prompt('Enter comment / reason to reopen this task:');
    if (!comment || !comment.trim()) return;
    await supabase.from('tasks').update({ status: 'REOPENED', admin_comment: comment.trim(), updated_at: new Date().toISOString() }).eq('id', taskId);
    onRefresh();
  };

  return (
    <div style={{ maxWidth: '900px', margin: '24px auto', padding: '0 16px' }}>
      <div style={{ background: 'white', padding: '20px', borderRadius: '12px', boxShadow: '0 2px 10px rgba(0,0,0,0.06)', marginBottom: '20px' }}>
        <h2 style={{ fontSize: '19px', marginBottom: '12px', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ClipboardList size={20} color="#2563eb" /> Assign New Issue / Task
        </h2>
        <form onSubmit={handleAssign} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div>
            <label style={labelStyle}>Assign to Security Officer</label>
            <select required value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} style={inputStyle}>
              <option value="">-- Select Registered Officer --</option>
              {officers.map((o) => <option key={o.id} value={o.id}>{o.full_name} ({o.username})</option>)}
            </select>
          </div>
          <div>
            <label style={labelStyle}>Issue Title</label>
            <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex: Main Gate Light Not Working" style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>Problem Details</label>
            <textarea rows={2} required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe the issue clearly..." style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>Live Issue Photo or Max 15s Video (Before)</label>
            {!cameraActive && !capturedPreview && (
              <button type="button" onClick={startLiveCamera} style={{ ...primaryBtnStyle, background: '#0f172a' }}>
                <Camera size={18} /> Open Live Camera (Photo / 15s Video)
              </button>
            )}
            {cameraActive && (
              <div style={{ textAlign: 'center' }}>
                <video ref={videoRef} autoPlay playsInline muted style={{ width: '100%', maxHeight: '320px', borderRadius: '8px', background: 'black' }} />
                <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                  {!recording ? (
                    <>
                      <button type="button" onClick={captureLiveIssuePhoto} style={{ ...primaryBtnStyle, background: '#16a34a' }}>
                        <Camera size={16} /> Photo
                      </button>
                      <button type="button" onClick={startVideoRecording} style={{ ...primaryBtnStyle, background: '#dc2626' }}>
                        <Video size={16} /> Rec 15s Video
                      </button>
                    </>
                  ) : (
                    <button type="button" onClick={stopVideoRecording} style={{ ...primaryBtnStyle, background: '#dc2626' }}>
                      <Square size={16} /> Stop ({recordSec}/15s)
                    </button>
                  )}
                  <button type="button" onClick={() => { stopVideoRecording(); stopLiveCamera(); }} style={{ padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', background: 'white', cursor: 'pointer' }}>Cancel</button>
                </div>
              </div>
            )}
            {capturedPreview && (
              <div style={{ textAlign: 'center' }}>
                {capturedType === 'video' ? (
                  <video src={capturedPreview} controls style={{ width: '100%', maxHeight: '300px', borderRadius: '8px', border: '2px solid #16a34a' }} />
                ) : (
                  <img src={capturedPreview} alt="Live Issue" style={{ width: '100%', maxHeight: '300px', objectFit: 'cover', borderRadius: '8px', border: '2px solid #16a34a' }} />
                )}
                <button type="button" onClick={startLiveCamera} style={{ marginTop: '8px', background: '#475569', color: 'white', border: 'none', padding: '6px 12px', borderRadius: '6px', fontSize: '12px', cursor: 'pointer' }}>
                  Retake Live Media
                </button>
              </div>
            )}
            <canvas ref={canvasRef} style={{ display: 'none' }} />
          </div>
          <button type="submit" disabled={submitting || !capturedBlob} style={{ ...primaryBtnStyle, opacity: !capturedBlob ? 0.5 : 1 }}>
            {submitting ? 'Assigning...' : 'Assign Task'}
          </button>
        </form>
      </div>

      <h3 style={{ fontSize: '16px', marginBottom: '12px', color: '#0f172a' }}>All Assigned Tasks ({tasks.length})</h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {tasks.map((t) => (
          <div key={t.id} style={{ background: 'white', padding: '16px', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.05)', borderLeft: `5px solid ${t.status === 'CLOSED' ? '#16a34a' : t.status === 'SUBMITTED' ? '#2563eb' : t.status === 'REOPENED' ? '#dc2626' : '#f59e0b'}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <h4 style={{ fontSize: '16px', color: '#0f172a' }}>{t.title}</h4>
                <p style={{ fontSize: '12px', color: '#475569' }}>Assigned to: <strong>{t.assigned_to_name}</strong></p>
              </div>
              <span style={{ padding: '4px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 'bold', background: '#e2e8f0', color: '#0f172a' }}>
                {t.status}
              </span>
            </div>
            <p style={{ fontSize: '13px', margin: '8px 0', color: '#334155' }}>{t.description}</p>
            {t.latitude && t.longitude && (
              <a href={`https://www.google.com/maps?q=${t.latitude},${t.longitude}`} target="_blank" rel="noreferrer" style={{ fontSize: '12px', color: '#2563eb', fontWeight: '600', textDecoration: 'underline' }}>
                View Location Pin ({t.latitude.toFixed(5)}, {t.longitude.toFixed(5)})
              </a>
            )}
            {t.admin_comment && (
              <p style={{ fontSize: '12px', color: '#dc2626', background: '#fee2e2', padding: '6px 10px', borderRadius: '6px', marginTop: '8px' }}>
                <strong>Reopen Note:</strong> {t.admin_comment}
              </p>
            )}
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '10px' }}>
              {t.before_photo_url && (
                <div>
                  <p style={{ fontSize: '11px', fontWeight: 'bold', color: '#475569' }}>Before Media:</p>
                  {t.before_photo_url.endsWith('.webm') ? (
                    <video src={t.before_photo_url} controls style={{ width: '180px', borderRadius: '8px' }} />
                  ) : (
                    <img src={t.before_photo_url} alt="Before" style={{ width: '160px', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
                  )}
                </div>
              )}
              {t.after_photo_url && (
                <div>
                  <p style={{ fontSize: '11px', fontWeight: 'bold', color: '#16a34a' }}>After Media (Officer):</p>
                  {t.after_photo_url.endsWith('.webm') ? (
                    <video src={t.after_photo_url} controls style={{ width: '180px', borderRadius: '8px' }} />
                  ) : (
                    <img src={t.after_photo_url} alt="After" style={{ width: '160px', borderRadius: '8px', border: '2px solid #16a34a' }} />
                  )}
                </div>
              )}
            </div>
            {t.officer_comment && <p style={{ fontSize: '12px', color: '#166534', marginTop: '6px' }}><strong>Officer Note:</strong> {t.officer_comment}</p>}
            <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
              <button
                onClick={() => handleCloseAndDownload(t)}
                disabled={closingId === t.id}
                style={{ background: '#16a34a', color: 'white', border: 'none', padding: '8px 14px', borderRadius: '6px', cursor: 'pointer', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <FileSpreadsheet size={15} /> {closingId === t.id ? 'Downloading & Deleting...' : 'Close & Download'}
              </button>
              <button
                onClick={() => handleReopenTask(t.id)}
                disabled={closingId === t.id}
                style={{ background: '#dc2626', color: 'white', border: 'none', padding: '8px 14px', borderRadius: '6px', cursor: 'pointer', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <RotateCcw size={15} /> Reopen with Comment
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ==========================================
// 10. OFFICER TASKS TAB
// ==========================================
function OfficerTasksTab({ tasks, onRefresh }) {
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [afterFile, setAfterFile] = useState(null);
  const [officerNote, setOfficerNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmitAfter = async (taskId) => {
    if (!afterFile) return alert('Please capture or upload an After Photo or Video.');
    setSubmitting(true);
    try {
      const ext = afterFile.name.split('.').pop();
      const fileName = `task_after_${taskId}_${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('task-photos').upload(fileName, afterFile, { contentType: afterFile.type, upsert: true });
      if (upErr) throw upErr;
      const { data: urlData } = supabase.storage.from('task-photos').getPublicUrl(fileName);

      const { error } = await supabase.from('tasks').update({
        after_photo_url: urlData.publicUrl,
        officer_comment: officerNote.trim(),
        status: 'SUBMITTED',
        updated_at: new Date().toISOString(),
      }).eq('id', taskId);
      if (error) throw error;

      alert('Task update submitted to Admin for review.');
      setSelectedTaskId(null);
      setAfterFile(null);
      setOfficerNote('');
      onRefresh();
    } catch (err) {
      alert('Error submitting task: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ maxWidth: '520px', margin: '16px auto', padding: '0 16px' }}>
      <h2 style={{ fontSize: '18px', marginBottom: '12px', color: '#0f172a' }}>My Assigned Tasks ({tasks.length})</h2>
      {tasks.length === 0 ? (
        <div style={{ background: 'white', padding: '24px', borderRadius: '12px', textAlign: 'center', color: '#64748b' }}>No tasks assigned to you right now.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {tasks.map((t) => (
            <div key={t.id} style={{ background: 'white', padding: '16px', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.06)', borderLeft: `5px solid ${t.status === 'CLOSED' ? '#16a34a' : t.status === 'REOPENED' ? '#dc2626' : '#f59e0b'}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ fontSize: '15px', color: '#0f172a' }}>{t.title}</h3>
                <span style={{ fontSize: '11px', fontWeight: 'bold', padding: '3px 8px', borderRadius: '999px', background: '#e2e8f0' }}>{t.status}</span>
              </div>
              <p style={{ fontSize: '13px', color: '#334155', margin: '6px 0' }}>{t.description}</p>
              {t.latitude && t.longitude && (
                <a href={`https://www.google.com/maps?q=${t.latitude},${t.longitude}`} target="_blank" rel="noreferrer" style={{ fontSize: '12px', color: '#2563eb', fontWeight: '600', textDecoration: 'underline' }}>
                  Open Location Pin in Google Maps
                </a>
              )}
              {t.admin_comment && (
                <p style={{ fontSize: '12px', color: '#dc2626', background: '#fee2e2', padding: '6px 10px', borderRadius: '6px', marginTop: '8px' }}>
                  <strong>Admin Reopen Comment:</strong> {t.admin_comment}
                </p>
              )}
              {t.before_photo_url && (
                <div style={{ marginTop: '8px' }}>
                  <p style={{ fontSize: '11px', fontWeight: 'bold', color: '#475569' }}>Issue Media (Before):</p>
                  {t.before_photo_url.endsWith('.webm') ? (
                    <video src={t.before_photo_url} controls style={{ width: '100%', maxHeight: '220px', borderRadius: '8px' }} />
                  ) : (
                    <img src={t.before_photo_url} alt="Before" style={{ width: '100%', maxHeight: '220px', objectFit: 'cover', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
                  )}
                </div>
              )}

              {(t.status === 'OPEN' || t.status === 'REOPENED') && (
                selectedTaskId === t.id ? (
                  <div style={{ marginTop: '10px', padding: '10px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                    <label style={labelStyle}>Upload After Photo or Short Video (Cleared Proof)</label>
                    <input type="file" accept="image/*,video/*" capture="environment" onChange={(e) => setAfterFile(e.target.files[0] || null)} style={{ fontSize: '13px', marginBottom: '8px' }} />
                    <textarea rows={2} placeholder="Add completion note (optional)" value={officerNote} onChange={(e) => setOfficerNote(e.target.value)} style={{ ...inputStyle, marginBottom: '8px' }} />
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button onClick={() => handleSubmitAfter(t.id)} disabled={submitting} style={{ ...primaryBtnStyle, padding: '8px', fontSize: '13px', background: '#16a34a' }}>
                        {submitting ? 'Submitting...' : 'Submit Completion'}
                      </button>
                      <button onClick={() => setSelectedTaskId(null)} style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', background: 'white', cursor: 'pointer' }}>Cancel</button>
                    </div>
                  </div>
                ) : (
                  <button onClick={() => setSelectedTaskId(t.id)} style={{ ...primaryBtnStyle, marginTop: '10px', padding: '10px', fontSize: '13px' }}>
                    <Camera size={16} /> Upload After Photo / Video & Complete
                  </button>
                )
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}


// ==========================================
// 11. FLAG THE ISSUE TAB (OPEN YELLOW ! PINS + AFTER PHOTO & REMARKS CLOSE BY OFFICERS)
// ==========================================
function FlagIssueTab({ currentUser, deviceLoc, flaggedIssues, onRefresh }) {
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [capturedBlob, setCapturedBlob] = useState(null);
  const [capturedType, setCapturedType] = useState('image');
  const [capturedPreview, setCapturedPreview] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  // Close issue with After Photo & Remarks states
  const [closingFlagId, setClosingFlagId] = useState(null);
  const [afterPhotoFile, setAfterPhotoFile] = useState(null);
  const [closeRemarks, setCloseRemarks] = useState('');
  const [closingLoading, setClosingLoading] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  const startLiveCamera = async () => {
    try {
      setCapturedBlob(null);
      setCapturedPreview('');
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: true });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => { if (videoRef.current) videoRef.current.srcObject = stream; }, 100);
    } catch (err) {
      alert('Camera error: ' + err.message);
    }
  };

  const stopLiveCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      setCapturedBlob(blob);
      setCapturedType('image');
      setCapturedPreview(URL.createObjectURL(blob));
      stopLiveCamera();
    }, 'image/jpeg', 0.85);
  };

  const startVideo = () => {
    chunksRef.current = [];
    const mr = new MediaRecorder(streamRef.current, { mimeType: 'video/webm' });
    mediaRecorderRef.current = mr;
    mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
    mr.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: 'video/webm' });
      setCapturedBlob(blob);
      setCapturedType('video');
      setCapturedPreview(URL.createObjectURL(blob));
      stopLiveCamera();
      clearInterval(timerRef.current);
      setRecording(false);
      setRecordSec(0);
    };
    mr.start();
    setRecording(true);
    setRecordSec(0);
    timerRef.current = setInterval(() => {
      setRecordSec((p) => {
        if (p >= 14) { stopVideo(); return 15; }
        return p + 1;
      });
    }, 1000);
  };

  const stopVideo = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    clearInterval(timerRef.current);
  };

  const handleSubmitFlag = async (e) => {
    e.preventDefault();
    if (!deviceLoc) return alert('GPS location is not available for this account or is still locking.');
    setSubmitting(true);
    try {
      let mediaUrl = null;
      if (capturedBlob) {
        const ext = capturedType === 'video' ? 'webm' : 'jpg';
        const fileName = `flag_${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from('flagged-issues')
          .upload(fileName, capturedBlob, { contentType: capturedType === 'video' ? 'video/webm' : 'image/jpeg' });
        if (upErr) throw upErr;
        mediaUrl = supabase.storage.from('flagged-issues').getPublicUrl(fileName).data.publicUrl;
      }

      const { error } = await supabase.from('flagged_issues').insert({
        title: title.trim(),
        details: details.trim(),
        latitude: deviceLoc.lat,
        longitude: deviceLoc.lng,
        media_url: mediaUrl,
        media_type: capturedBlob ? capturedType : null,
        created_by_id: currentUser.id,
        created_by_name: currentUser.full_name,
        status: 'open',
      });
      if (error) throw error;

      alert('Issue flagged. The yellow (!) pin is now visible on all Officer and Admin maps.');
      setTitle('');
      setDetails('');
      setCapturedBlob(null);
      setCapturedPreview('');
      onRefresh();
    } catch (err) {
      alert('Flag error: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseWithAfterPhoto = async (flagId) => {
    if (!afterPhotoFile) return alert('Please take or select an After Photo first.');
    if (!closeRemarks.trim()) return alert('Please enter closing remarks.');
    setClosingLoading(true);
    try {
      const ext = afterPhotoFile.name.split('.').pop() || 'jpg';
      const fileName = `flag_after_${flagId}_${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('flagged-issues')
        .upload(fileName, afterPhotoFile, { contentType: afterPhotoFile.type || 'image/jpeg', upsert: true });
      if (upErr) throw upErr;

      const afterUrl = supabase.storage.from('flagged-issues').getPublicUrl(fileName).data.publicUrl;

      const { error: updErr } = await supabase
        .from('flagged_issues')
        .update({
          status: 'closed',
          after_photo_url: afterUrl,
          closed_by: currentUser.full_name,
          closed_at: new Date().toISOString(),
          closed_remarks: closeRemarks.trim(),
        })
        .eq('id', flagId);
      if (updErr) throw updErr;

      alert('Issue closed successfully! The yellow (!) pin has been cleared from the map.');
      setClosingFlagId(null);
      setAfterPhotoFile(null);
      setCloseRemarks('');
      onRefresh();
    } catch (err) {
      alert('Error closing issue: ' + err.message);
    } finally {
      setClosingLoading(false);
    }
  };

  const handleDeleteFlag = async (id) => {
    if (!window.confirm('Are you sure you want to permanently delete this flagged issue pin?')) return;
    await supabase.from('flagged_issues').delete().eq('id', id);
    onRefresh();
  };

  const openFlags = flaggedIssues.filter((f) => f.status !== 'closed');
  const closedFlags = flaggedIssues.filter((f) => f.status === 'closed');

  return (
    <div style={{ maxWidth: '560px', margin: '16px auto', padding: '0 16px' }}>
      {currentUser.role !== 'ADMIN' && (
        <div style={{ background: 'white', padding: '18px', borderRadius: '12px', boxShadow: '0 2px 10px rgba(0,0,0,0.08)', marginBottom: '16px' }}>
          <h2 style={{ fontSize: '18px', marginBottom: '6px', color: '#854d0e', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertTriangle size={20} color="#eab308" /> Flag the Issue (Any Location)
          </h2>
          <p style={{ fontSize: '12px', color: '#64748b', marginBottom: '12px' }}>
            GPS: {deviceLoc ? `Active (${deviceLoc.lat.toFixed(5)}, ${deviceLoc.lng.toFixed(5)})` : 'Acquiring GPS...'}
          </p>

          <form onSubmit={handleSubmitFlag} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <input type="text" required placeholder="Heading (Ex: Broken Fence / Water Leak)" value={title} onChange={(e) => setTitle(e.target.value)} style={inputStyle} />
            <textarea rows={3} required placeholder="Enter issue details..." value={details} onChange={(e) => setDetails(e.target.value)} style={inputStyle} />

            {!cameraActive && !capturedPreview && (
              <button type="button" onClick={startLiveCamera} style={{ ...primaryBtnStyle, background: '#0f172a' }}>
                <Camera size={18} /> Open Camera (Photo / 15s Video)
              </button>
            )}
            {cameraActive && (
              <div style={{ textAlign: 'center' }}>
                <video ref={videoRef} autoPlay playsInline muted style={{ width: '100%', borderRadius: '8px', background: 'black' }} />
                <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                  {!recording ? (
                    <>
                      <button type="button" onClick={capturePhoto} style={{ ...primaryBtnStyle, background: '#16a34a' }}>
                        <Camera size={16} /> Photo
                      </button>
                      <button type="button" onClick={startVideo} style={{ ...primaryBtnStyle, background: '#dc2626' }}>
                        <Video size={16} /> Rec 15s Video
                      </button>
                    </>
                  ) : (
                    <button type="button" onClick={stopVideo} style={{ ...primaryBtnStyle, background: '#dc2626' }}>
                      <Square size={16} /> Stop ({recordSec}/15s)
                    </button>
                  )}
                </div>
              </div>
            )}
            {capturedPreview && (
              <div>
                {capturedType === 'video' ? (
                  <video src={capturedPreview} controls style={{ width: '100%', borderRadius: '8px' }} />
                ) : (
                  <img src={capturedPreview} alt="Flag" style={{ width: '100%', borderRadius: '8px' }} />
                )}
                <button type="button" onClick={startLiveCamera} style={{ marginTop: '6px', padding: '6px 12px', borderRadius: '6px', border: 'none', background: '#475569', color: 'white', cursor: 'pointer' }}>Retake</button>
              </div>
            )}
            <canvas ref={canvasRef} style={{ display: 'none' }} />

            <button type="submit" disabled={submitting} style={{ ...primaryBtnStyle, background: '#eab308', color: '#0f172a' }}>
              {submitting ? 'Flagging...' : 'Post Yellow (!) Issue Pin'}
            </button>
          </form>
        </div>
      )}

      <h3 style={{ fontSize: '15px', marginBottom: '10px' }}>Active Flagged Issues ({openFlags.length})</h3>
      {openFlags.length === 0 ? (
        <div style={{ background: 'white', padding: '20px', borderRadius: '12px', textAlign: 'center', color: '#64748b', marginBottom: '16px' }}>No active flagged issues.</div>
      ) : (
        openFlags.map((f) => (
          <div key={f.id} style={{ background: '#fefce8', border: '1px solid #facc15', borderLeft: '5px solid #eab308', borderRadius: '10px', padding: '12px', marginBottom: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>{f.title}</strong>
              {(currentUser.role === 'ADMIN' || f.created_by_id === currentUser.id) && (
                <button onClick={() => handleDeleteFlag(f.id)} style={{ background: '#dc2626', color: 'white', border: 'none', padding: '4px 10px', borderRadius: '6px', fontSize: '12px', cursor: 'pointer' }}>Delete</button>
              )}
            </div>
            <p style={{ fontSize: '13px', margin: '4px 0' }}>{f.details}</p>
            {f.media_url && (f.media_type === 'video' ? (
              <video src={f.media_url} controls style={{ width: '100%', maxHeight: '200px', borderRadius: '8px', marginTop: '6px' }} />
            ) : (
              <img src={f.media_url} alt="Issue" style={{ width: '100%', maxHeight: '200px', objectFit: 'cover', borderRadius: '8px', marginTop: '6px' }} />
            ))}
            <p style={{ fontSize: '11px', color: '#854d0e', marginTop: '6px' }}>
              Flagged by {f.created_by_name} • {new Date(f.created_at).toLocaleString('en-IN', { hour12: true })}
            </p>

            {/* Upload After Photo + Remarks & Close Option (Available to ALL Officers & Admin) */}
            {closingFlagId === f.id ? (
              <div style={{ marginTop: '10px', padding: '10px', background: 'white', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                <label style={labelStyle}>Upload / Capture After Photo to Close</label>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => setAfterPhotoFile(e.target.files[0] || null)}
                  style={{ fontSize: '13px', marginBottom: '8px', width: '100%' }}
                />
                <label style={labelStyle}>Closing Remarks</label>
                <textarea
                  rows={2}
                  placeholder="Enter closing remarks (e.g., Repaired / Cleared)..."
                  value={closeRemarks}
                  onChange={(e) => setCloseRemarks(e.target.value)}
                  style={{ ...inputStyle, marginBottom: '8px' }}
                />
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => handleCloseWithAfterPhoto(f.id)}
                    disabled={closingLoading}
                    style={{ ...primaryBtnStyle, padding: '8px', fontSize: '13px', background: '#16a34a' }}
                  >
                    {closingLoading ? 'Closing...' : 'Upload & Close Issue'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setClosingFlagId(null); setAfterPhotoFile(null); setCloseRemarks(''); }}
                    style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#f8fafc', cursor: 'pointer' }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setClosingFlagId(f.id)}
                style={{ ...primaryBtnStyle, marginTop: '8px', padding: '8px 12px', fontSize: '13px', background: '#16a34a' }}
              >
                <Camera size={15} /> Resolve (After Photo & Remarks)
              </button>
            )}
          </div>
        ))
      )}

      {/* Closed Flagged Issues Section */}
      {closedFlags.length > 0 && (
        <div style={{ marginTop: '18px' }}>
          <h3 style={{ fontSize: '15px', marginBottom: '10px', color: '#166534' }}>Closed Flagged Issues ({closedFlags.length})</h3>
          {closedFlags.map((f) => (
            <div key={f.id} style={{ background: '#f0fdf4', border: '1px solid #86efac', borderLeft: '5px solid #16a34a', borderRadius: '10px', padding: '12px', marginBottom: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{f.title}</strong>
                {currentUser.role === 'ADMIN' && (
                  <button onClick={() => handleDeleteFlag(f.id)} style={{ background: '#dc2626', color: 'white', border: 'none', padding: '4px 10px', borderRadius: '6px', fontSize: '11px', cursor: 'pointer' }}>Delete</button>
                )}
              </div>
              <p style={{ fontSize: '12px', color: '#334155', margin: '4px 0' }}>{f.details}</p>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '6px' }}>
                {f.media_url && f.media_type !== 'video' && (
                  <div>
                    <small style={{ color: '#64748b', display: 'block' }}>Before:</small>
                    <img src={f.media_url} alt="Before" style={{ width: '110px', height: '80px', objectFit: 'cover', borderRadius: '6px' }} />
                  </div>
                )}
                {f.after_photo_url && (
                  <div>
                    <small style={{ color: '#166534', display: 'block', fontWeight: 'bold' }}>After:</small>
                    <img src={f.after_photo_url} alt="After" style={{ width: '110px', height: '80px', objectFit: 'cover', borderRadius: '6px', border: '2px solid #16a34a' }} />
                  </div>
                )}
              </div>
              {f.closed_remarks && (
                <p style={{ fontSize: '12px', color: '#166534', marginTop: '6px' }}>
                  <strong>Closing Remarks:</strong> {f.closed_remarks}
                </p>
              )}
              <p style={{ fontSize: '11px', color: '#166534', marginTop: '6px' }}>
                Closed by {f.closed_by || 'Officer'} • {f.closed_at ? new Date(f.closed_at).toLocaleString('en-IN', { hour12: true }) : ''}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
