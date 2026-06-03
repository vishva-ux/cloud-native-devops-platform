import React, { useState, useEffect } from 'react';

// Seeding local fallback mock data in case backend is offline
const MOCK_SERVICES = [
  { id: 1, name: "auth-service", description: "Handles user authentication and JWT validation", status: "Healthy", owner: "Security Team", replica_count: 3, created_at: "2026-06-03T00:00:00Z", updated_at: "2026-06-03T00:00:00Z" },
  { id: 2, name: "catalog-service", description: "Manages the product catalog database queries", status: "Healthy", owner: "Catalog Team", replica_count: 2, created_at: "2026-06-03T00:00:00Z", updated_at: "2026-06-03T00:00:00Z" },
  { id: 3, name: "payment-gateway", description: "Integrates with stripe/paypal API providers", status: "Healthy", owner: "Billing Team", replica_count: 2, created_at: "2026-06-03T00:00:00Z", updated_at: "2026-06-03T00:00:00Z" },
  { id: 4, name: "notification-worker", description: "Asynchronously sends emails and SMS notices", status: "Degraded", owner: "Comm Team", replica_count: 1, created_at: "2026-06-03T00:00:00Z", updated_at: "2026-06-03T00:00:00Z" },
];

function App() {
  // Configuration State
  const [apiBaseUrl, setApiBaseUrl] = useState(() => {
    // Detect environment or default to local FastAPI dev port 8000
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      return 'http://localhost:8000';
    }
    // When running inside Kubernetes, it will route through NGINX Ingress
    return window.location.origin;
  });

  // Application State
  const [services, setServices] = useState([]);
  const [isBackendOnline, setIsBackendOnline] = useState(false);
  const [dbStatus, setDbStatus] = useState("DISCONNECTED");
  const [apiLatency, setApiLatency] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  
  // Auth State
  const [token, setToken] = useState(() => sessionStorage.getItem('devops_token') || '');
  const [username, setUsername] = useState(() => sessionStorage.getItem('devops_username') || '');
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [authError, setAuthError] = useState('');

  // Service Form State
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formOwner, setFormOwner] = useState('Platform Engineering');
  const [formReplicas, setFormReplicas] = useState(1);
  const [formStatus, setFormStatus] = useState('Healthy');
  const [editingId, setEditingId] = useState(null);

  // UI Toast State
  const [toast, setToast] = useState(null);

  // Trigger Toast Notification
  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Fetch Services & Health Status
  const fetchData = async () => {
    setIsLoading(true);
    const start = performance.now();
    try {
      // 1. Check API Health
      const healthRes = await fetch(`${apiBaseUrl}/health`, { signal: AbortSignal.timeout(3000) });
      const end = performance.now();
      setApiLatency(Math.round(end - start));
      
      if (healthRes.ok) {
        const healthData = await healthRes.json();
        setIsBackendOnline(true);
        setDbStatus(healthData.database || "CONNECTED");

        // 2. Fetch Services
        const servicesRes = await fetch(`${apiBaseUrl}/api/services`);
        if (servicesRes.ok) {
          const servicesData = await servicesRes.json();
          setServices(servicesData);
        } else {
          throw new Error("Failed to load services");
        }
      } else {
        throw new Error("Backend offline");
      }
    } catch (error) {
      console.warn("Backend API not reachable. Using simulated client mock mode.", error);
      setIsBackendOnline(false);
      setDbStatus("OFFLINE_SIMULATION");
      setServices(MOCK_SERVICES);
      setApiLatency(0);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // Poll stats every 10 seconds for simulated real-time updates
    const interval = setInterval(fetchData, 10000);
    return () => clearInterval(interval);
  }, [apiBaseUrl]);

  // Auth: Handle login
  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    
    if (!isBackendOnline) {
      // Offline mock authentication for local UI presentation
      if (loginUser === 'admin' && loginPass === 'adminpassword') {
        const mockToken = 'mock-jwt-token-value-12345';
        setToken(mockToken);
        setUsername('admin');
        sessionStorage.setItem('devops_token', mockToken);
        sessionStorage.setItem('devops_username', 'admin');
        showToast("Logged in successfully (Mock Mode)!");
        setLoginUser('');
        setLoginPass('');
      } else {
        setAuthError('Invalid credentials. Use admin / adminpassword');
      }
      return;
    }

    try {
      const formData = new URLSearchParams();
      formData.append('username', loginUser);
      formData.append('password', loginPass);

      const res = await fetch(`${apiBaseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData
      });

      if (res.ok) {
        const data = await res.json();
        setToken(data.access_token);
        setUsername(loginUser);
        sessionStorage.setItem('devops_token', data.access_token);
        sessionStorage.setItem('devops_username', loginUser);
        showToast("Logged in successfully!");
        setLoginUser('');
        setLoginPass('');
      } else {
        const err = await res.json();
        setAuthError(err.detail || "Authentication failed");
      }
    } catch (error) {
      setAuthError("Could not connect to auth endpoint");
    }
  };

  // Auth: Handle logout
  const handleLogout = () => {
    setToken('');
    setUsername('');
    sessionStorage.removeItem('devops_token');
    sessionStorage.removeItem('devops_username');
    showToast("Logged out successfully");
  };

  // CRUD: Create or Update service
  const handleSubmitService = async (e) => {
    e.preventDefault();
    
    const payload = {
      name: formName,
      description: formDesc,
      owner: formOwner,
      replica_count: parseInt(formReplicas),
      status: formStatus
    };

    if (!isBackendOnline) {
      // Offline mock mutations
      if (editingId) {
        setServices(services.map(s => s.id === editingId ? { ...s, ...payload, updated_at: new Date().toISOString() } : s));
        showToast(`Updated ${formName} successfully (Mock Mode)`);
      } else {
        const newId = services.length > 0 ? Math.max(...services.map(s => s.id)) + 1 : 1;
        setServices([...services, { ...payload, id: newId, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }]);
        showToast(`Registered ${formName} successfully (Mock Mode)`);
      }
      resetForm();
      return;
    }

    try {
      const url = editingId ? `${apiBaseUrl}/api/services/${editingId}` : `${apiBaseUrl}/api/services`;
      const method = editingId ? 'PUT' : 'POST';
      const headers = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      };

      const res = await fetch(url, {
        method,
        headers,
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        showToast(editingId ? "Service updated successfully!" : "Service registered successfully!");
        resetForm();
        fetchData();
      } else {
        const err = await res.json();
        showToast(err.detail || "Action failed", "error");
      }
    } catch (error) {
      showToast("Error communicating with backend API", "error");
    }
  };

  // CRUD: Delete service
  const handleDeleteService = async (id, name) => {
    if (!window.confirm(`Are you sure you want to deregister ${name}?`)) return;

    if (!isBackendOnline) {
      setServices(services.filter(s => s.id !== id));
      showToast(`Deregistered ${name} successfully (Mock Mode)`);
      return;
    }

    try {
      const res = await fetch(`${apiBaseUrl}/api/services/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (res.ok) {
        showToast("Service deleted successfully!");
        fetchData();
      } else {
        const err = await res.json();
        showToast(err.detail || "Delete operation failed", "error");
      }
    } catch (error) {
      showToast("Error communicating with backend API", "error");
    }
  };

  // Select service to edit
  const handleEditClick = (service) => {
    setEditingId(service.id);
    setFormName(service.name);
    setFormDesc(service.description || '');
    setFormOwner(service.owner);
    setFormReplicas(service.replica_count);
    setFormStatus(service.status);
  };

  const resetForm = () => {
    setEditingId(null);
    setFormName('');
    setFormDesc('');
    setFormOwner('Platform Engineering');
    setFormReplicas(1);
    setFormStatus('Healthy');
  };

  // Aggregate stats
  const totalServices = services.length;
  const healthyServices = services.filter(s => s.status === 'Healthy').length;
  const totalReplicas = services.reduce((sum, s) => sum + (s.replica_count || 0), 0);

  return (
    <div className="app-container">
      {/* Toast Notification */}
      {toast && (
        <div className={`toast ${toast.type}`}>
          <span>{toast.type === 'error' ? '❌' : '⚡'}</span>
          <div>{toast.message}</div>
        </div>
      )}

      {/* Header */}
      <header>
        <div className="brand">
          <div className="logo-icon">🎛️</div>
          <div>
            <h1 className="brand-title">Antigravity K8s</h1>
            <div className="brand-subtitle">Platform Service Catalog</div>
          </div>
        </div>
        
        <div className="header-actions">
          {/* API Base config */}
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>API Target:</label>
            <input 
              type="text" 
              className="form-control" 
              style={{ width: '180px', padding: '0.35rem 0.5rem', fontSize: '0.8rem', borderRadius: '4px' }}
              value={apiBaseUrl} 
              onChange={(e) => setApiBaseUrl(e.target.value)} 
            />
          </div>

          {username ? (
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
              <div className="user-badge">
                <span className="user-avatar">{username[0].toUpperCase()}</span>
                <span>{username}</span>
              </div>
              <button className="btn btn-secondary" style={{ padding: '0.4rem 0.8rem' }} onClick={handleLogout}>Logout</button>
            </div>
          ) : (
            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>🔒 Read-Only Mode</div>
          )}
        </div>
      </header>

      {/* Backend Status Bar */}
      {isBackendOnline ? (
        <div className="health-status-bar">
          <div>🟢 <strong>Connected to Backend API:</strong> running at <code>{apiBaseUrl}</code></div>
          <div>Database: <strong>{dbStatus}</strong> | API Latency: <strong>{apiLatency}ms</strong></div>
        </div>
      ) : (
        <div className="health-status-bar down">
          <div>⚠️ <strong>Running in Offline Sandbox Simulation:</strong> Cannot contact API at <code>{apiBaseUrl}</code></div>
          <div>All operations are simulated in client memory. Start the FastAPI backend on port 8000 to sync.</div>
        </div>
      )}

      {/* Stat Cards */}
      <section className="dashboard-summary">
        <div className="glass-card summary-card">
          <div className="summary-icon" style={{ backgroundColor: 'rgba(59, 130, 246, 0.15)', color: 'var(--accent-blue)' }}>🖥️</div>
          <div className="summary-details">
            <h4>Active Services</h4>
            <p>{isLoading ? '...' : totalServices}</p>
          </div>
        </div>

        <div className="glass-card summary-card">
          <div className="summary-icon" style={{ backgroundColor: 'rgba(16, 185, 129, 0.15)', color: 'var(--status-healthy)' }}>✅</div>
          <div className="summary-details">
            <h4>Healthy Status</h4>
            <p>{isLoading ? '...' : `${healthyServices} / ${totalServices}`}</p>
          </div>
        </div>

        <div className="glass-card summary-card">
          <div className="summary-icon" style={{ backgroundColor: 'rgba(139, 92, 246, 0.15)', color: 'var(--accent-purple)' }}>🚀</div>
          <div className="summary-details">
            <h4>Total Pod Replicas</h4>
            <p>{isLoading ? '...' : totalReplicas}</p>
          </div>
        </div>

        <div className="glass-card summary-card">
          <div className="summary-icon" style={{ backgroundColor: 'rgba(6, 182, 212, 0.15)', color: 'var(--accent-cyan)' }}>⏳</div>
          <div className="summary-details">
            <h4>API Performance</h4>
            <p>{isBackendOnline ? `${apiLatency}ms` : '0ms'}</p>
          </div>
        </div>
      </section>

      {/* Main Grid Content */}
      <main className="main-layout">
        
        {/* Left Hand side: Microservices list */}
        <section>
          <div className="section-header">
            <h2 className="section-title">Microservices Inventory</h2>
            <button className="btn btn-secondary" style={{ padding: '0.4rem 0.8rem' }} onClick={fetchData} disabled={isLoading}>
              {isLoading ? 'Syncing...' : '🔄 Refresh'}
            </button>
          </div>

          {isLoading && services.length === 0 ? (
            <div style={{ padding: '4rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
              <h3>Loading cluster details...</h3>
            </div>
          ) : services.length === 0 ? (
            <div className="glass-card" style={{ padding: '4rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
              <h3>No microservices found.</h3>
              <p style={{ marginTop: '0.5rem' }}>Login to register the first microservice in this cluster catalog.</p>
            </div>
          ) : (
            <div className="services-grid">
              {services.map((service) => (
                <div key={service.id} className="glass-card service-card">
                  <div className="service-header">
                    <div>
                      <h3 className="service-name">{service.name}</h3>
                      <span className="service-owner">{service.owner}</span>
                    </div>
                    <span className={`status-badge ${service.status.toLowerCase()}`}>
                      <span className="status-dot"></span>
                      {service.status}
                    </span>
                  </div>

                  <p className="service-desc">{service.description || 'No description provided.'}</p>

                  <div className="service-footer">
                    <div className="replica-count">
                      <span className="replica-icon">👥</span> Replicas: <strong>{service.replica_count}</strong>
                    </div>
                    
                    {username && (
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button 
                          className="btn btn-secondary" 
                          style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem', borderRadius: '4px' }}
                          onClick={() => handleEditClick(service)}
                        >
                          ✏️ Edit
                        </button>
                        <button 
                          className="btn btn-danger" 
                          style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem', borderRadius: '4px', border: 'none' }}
                          onClick={() => handleDeleteService(service.id, service.name)}
                        >
                          🗑️
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right Hand side: Admin control pane / Login */}
        <section className="management-pane">
          {!username ? (
            <div className="glass-card">
              <h2 className="section-title" style={{ marginBottom: '1.5rem' }}>Admin Control Gate</h2>
              <form onSubmit={handleLogin}>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
                  Login to write, update, or deregister microservices.
                </p>
                
                {authError && (
                  <div style={{ color: 'var(--status-down)', fontSize: '0.85rem', marginBottom: '1rem', padding: '0.5rem', background: 'rgba(239, 68, 68, 0.1)', borderRadius: '4px', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
                    ⚠️ {authError}
                  </div>
                )}

                <div className="form-group">
                  <label>Username</label>
                  <input 
                    type="text" 
                    className="form-control" 
                    required 
                    value={loginUser} 
                    onChange={(e) => setLoginUser(e.target.value)} 
                    placeholder="e.g. admin"
                  />
                </div>

                <div className="form-group">
                  <label>Password</label>
                  <input 
                    type="password" 
                    className="form-control" 
                    required 
                    value={loginPass} 
                    onChange={(e) => setLoginPass(e.target.value)} 
                    placeholder="e.g. adminpassword"
                  />
                </div>

                <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '0.5rem' }}>
                  Unlock Dashboard
                </button>
              </form>

              <div style={{ marginTop: '1.5rem', padding: '0.75rem', border: '1px dashed var(--border-color)', borderRadius: '0.5rem', fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
                💡 <strong>Credentials:</strong><br />
                Use <code>admin</code> and <code>adminpassword</code>.
              </div>
            </div>
          ) : (
            <div className="glass-card">
              <h2 className="section-title" style={{ marginBottom: '1.5rem' }}>
                {editingId ? 'Edit Microservice' : 'Register Service'}
              </h2>
              
              <form onSubmit={handleSubmitService}>
                <div className="form-group">
                  <label>Service Identifier</label>
                  <input 
                    type="text" 
                    className="form-control" 
                    required 
                    disabled={!!editingId}
                    placeholder="e.g. catalog-service"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label>Description</label>
                  <textarea 
                    className="form-control" 
                    rows="3"
                    placeholder="Describe this microservice's role in the architecture"
                    value={formDesc}
                    onChange={(e) => setFormDesc(e.target.value)}
                  ></textarea>
                </div>

                <div className="form-group">
                  <label>Responsible Team</label>
                  <input 
                    type="text" 
                    className="form-control" 
                    required
                    value={formOwner}
                    onChange={(e) => setFormOwner(e.target.value)}
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Replicas</label>
                    <input 
                      type="number" 
                      className="form-control" 
                      min="0"
                      max="20"
                      required
                      value={formReplicas}
                      onChange={(e) => setFormReplicas(e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label>Mesh Status</label>
                    <select 
                      className="form-control"
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value)}
                    >
                      <option value="Healthy">Healthy</option>
                      <option value="Degraded">Degraded</option>
                      <option value="Down">Down</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem' }}>
                  <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
                    {editingId ? 'Save Config' : 'Deploy Catalog'}
                  </button>
                  {editingId && (
                    <button type="button" className="btn btn-secondary" onClick={resetForm}>
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            </div>
          )}

          {/* Quick cluster actions info box */}
          <div className="glass-card">
            <h3 style={{ fontSize: '0.95rem', fontFamily: 'var(--font-mono)', marginBottom: '0.75rem' }}>Cluster Context Details</h3>
            <ul style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', listStyleType: 'none', lineHeight: '1.6' }}>
              <li>🌐 Ingress: <code>devops.local/</code></li>
              <li>🛡️ Mesh mTLS: <code>STRICT</code></li>
              <li>📊 Scraping Period: <code>10s</code></li>
              <li>📦 Dynamic Registry: <code>enabled</code></li>
            </ul>
          </div>
        </section>

      </main>
    </div>
  );
}

export default App;
