import React, { useState, useEffect, useContext, useCallback, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import {
  Calendar,
  MapPin,
  Clock,
  CheckCircle,
  Clock3,
  XCircle,
  Users,
  AlertCircle,
  Compass,
  Grid,
  RefreshCw,
  Activity,
  Store,
  Shield,
  TrendingUp,
  ArrowRight,
  CalendarCheck,
  Wallet,
} from 'lucide-react';
import api from '../utils/api';

const STATUS_STYLES = {
  Approved: 'bg-green-500/10 text-green-400 border-green-500/20',
  Rejected: 'bg-red-500/10 text-red-400 border-red-500/20',
  Pending: 'bg-primary-500/10 text-primary-400 border-primary-500/20',
};

const getErrorMessage = (err, fallback) => {
  if (err.code === 'ECONNABORTED') {
    return 'The server took too long to respond. Please check that the backend is online and try again.';
  }
  return err.response?.data?.message || fallback;
};

const startOfToday = () => {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now;
};

const formatDate = (value) => {
  if (!value) return 'N/A';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'N/A'
    : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
};

const Dashboard = () => {
  const { user, logout } = useContext(AuthContext);
  const navigate = useNavigate();
  const bookingsSectionRef = useRef(null);

  const [bookings, setBookings] = useState([]);
  const [adminStats, setAdminStats] = useState(null);
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');

  const isAdmin = user?.role === 'admin';

  const fetchDashboardData = useCallback(
    async ({ silent = false } = {}) => {
      if (!user) return;
      try {
        if (silent) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }
        setError('');
        setActionError('');

        if (user.role === 'admin') {
          const [statsRes, bookingsRes] = await Promise.all([
            api.get('/admin/stats'),
            api.get('/bookings'),
          ]);
          setAdminStats(statsRes.data);
          setBookings(Array.isArray(bookingsRes.data) ? bookingsRes.data : []);
        } else {
          const { data } = await api.get('/bookings/my-bookings');
          setBookings(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        console.error(err);
        if (err.response?.status === 401) {
          logout();
          navigate('/login');
          return;
        }
        setError(getErrorMessage(err, 'Unable to load dashboard data right now.'));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user, logout, navigate]
  );

  useEffect(() => {
    if (!user) {
      navigate('/login');
      return;
    }
    fetchDashboardData();
  }, [user, navigate, fetchDashboardData]);

  const customerStats = useMemo(() => {
    const today = startOfToday();
    let upcoming = 0;
    let completed = 0;
    let pending = 0;
    let totalInvestment = 0;

    bookings.forEach((b) => {
      const eventDate = new Date(b.eventDate);
      const isFutureOrToday = !Number.isNaN(eventDate.getTime()) && eventDate >= today;

      if (b.status === 'Pending') pending += 1;
      if (b.status !== 'Rejected') {
        totalInvestment += b.totalAmount || 0;
        if (isFutureOrToday) {
          upcoming += 1;
        } else if (b.status === 'Approved') {
          completed += 1;
        }
      }
    });

    return {
      total: bookings.length,
      upcoming,
      completed,
      pending,
      totalInvestment,
    };
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    const sorted = [...bookings].sort(
      (a, b) => new Date(b.createdAt || b.eventDate) - new Date(a.createdAt || a.eventDate)
    );
    if (statusFilter === 'All') return sorted;
    return sorted.filter((b) => b.status === statusFilter);
  }, [bookings, statusFilter]);

  const recentActivity = useMemo(() => {
    return [...bookings]
      .sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt || b.eventDate) -
          new Date(a.updatedAt || a.createdAt || a.eventDate)
      )
      .slice(0, 5);
  }, [bookings]);

  const handleCancel = async (id) => {
    if (!window.confirm('Are you sure you want to cancel this booking request?')) return;
    setActionError('');
    try {
      await api.delete(`/bookings/${id}`);
      setBookings((prev) => prev.filter((b) => b._id !== id));
    } catch (err) {
      setActionError(getErrorMessage(err, 'Cancellation failed.'));
    }
  };

  const handleAdminStatusUpdate = async (id, status) => {
    setActionError('');
    try {
      await api.put(`/bookings/${id}/status`, { status });
      setBookings((prev) => prev.map((b) => (b._id === id ? { ...b, status } : b)));
      const statsRes = await api.get('/admin/stats');
      setAdminStats(statsRes.data);
    } catch (err) {
      setActionError(getErrorMessage(err, 'Unable to update booking status.'));
    }
  };

  const scrollToBookings = () => {
    setStatusFilter('All');
    bookingsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (!user || loading) {
    return (
      <div className="flex flex-col justify-center items-center h-screen bg-midnight gap-4">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500"></div>
        <p className="text-xs font-black uppercase tracking-widest text-primary-400">
          Loading your dashboard...
        </p>
      </div>
    );
  }

  return (
    <div className="bg-midnight min-h-screen py-8 md:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* 1. Welcome Section */}
        <section className="bg-white/5 backdrop-blur-xl rounded-[2rem] border border-primary-500/20 p-6 md:p-8 shadow-2xl">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary-500/10 border border-primary-500/30 text-primary-300 text-[10px] font-black uppercase tracking-widest mb-4">
                {isAdmin ? <Shield size={12} /> : <CalendarCheck size={12} />}
                {isAdmin ? 'Administrator Dashboard' : 'Customer Dashboard'}
              </div>
              <h1 className="text-3xl md:text-4xl font-black text-primary-200 tracking-tight uppercase">
                Welcome back, {user.name}
              </h1>
              <p className="text-primary-400/90 text-sm md:text-base mt-2 max-w-2xl font-medium">
                {isAdmin
                  ? 'Monitor platform bookings, review pending approvals, and jump straight into vendor and treasury management.'
                  : 'Track your upcoming celebrations, manage pending requests, and explore verified vendors for your next event.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {isAdmin ? (
                <Link
                  to="/admin"
                  className="btn-gold px-6 py-3 rounded-xl font-black uppercase tracking-widest text-xs inline-flex items-center gap-2"
                >
                  Open Admin Console <ArrowRight size={14} />
                </Link>
              ) : (
                <Link
                  to="/vendors"
                  className="btn-gold px-6 py-3 rounded-xl font-black uppercase tracking-widest text-xs inline-flex items-center gap-2"
                >
                  Explore Vendors <ArrowRight size={14} />
                </Link>
              )}
              <Link
                to="/categories"
                className="px-5 py-3 rounded-xl font-black uppercase tracking-widest text-xs text-primary-200 bg-white/5 hover:bg-white/10 border border-primary-500/20 transition-all"
              >
                Browse Categories
              </Link>
              <button
                type="button"
                onClick={() => fetchDashboardData({ silent: true })}
                disabled={refreshing}
                className="px-4 py-3 rounded-xl font-black uppercase tracking-widest text-xs text-primary-300 bg-white/5 hover:bg-white/10 border border-primary-500/20 inline-flex items-center gap-2 transition-all disabled:opacity-50"
              >
                <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
                Refresh
              </button>
            </div>
          </div>
        </section>

        {error ? (
          <div className="p-10 md:p-14 text-center bg-white/5 rounded-[2rem] border border-red-500/20 shadow-xl">
            <AlertCircle className="mx-auto text-red-400 mb-4 h-12 w-12" />
            <h2 className="text-xl font-black mb-2 text-primary-200 uppercase tracking-tight">
              Could Not Load Dashboard
            </h2>
            <p className="text-primary-400 text-sm mb-6 max-w-md mx-auto">{error}</p>
            <button
              type="button"
              onClick={() => fetchDashboardData()}
              className="btn-gold font-black text-midnight px-8 py-3 rounded-xl uppercase tracking-widest text-xs"
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            {/* 2. Overview Statistics */}
            {isAdmin && adminStats ? (
              <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
                <StatCard
                  icon={<Calendar size={20} />}
                  label="Total Bookings"
                  value={adminStats.totalBookings}
                  hint="Across all event types"
                />
                <StatCard
                  icon={<Clock3 size={20} />}
                  label="Pending Approvals"
                  value={adminStats.pendingBookings}
                  hint="Awaiting review"
                  accent="text-amber-300"
                />
                <StatCard
                  icon={<Store size={20} />}
                  label="Active Vendors"
                  value={adminStats.totalVendors}
                  hint="Listed in registry"
                />
                <StatCard
                  icon={<TrendingUp size={20} />}
                  label="Approved Revenue"
                  value={`₹${(adminStats.totalRevenue || 0).toLocaleString()}`}
                  hint="From confirmed bookings"
                />
              </section>
            ) : (
              <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
                <StatCard
                  icon={<Calendar size={20} />}
                  label="Total Bookings"
                  value={customerStats.total}
                  hint={`${customerStats.pending} pending approval`}
                />
                <StatCard
                  icon={<Clock3 size={20} />}
                  label="Upcoming Events"
                  value={customerStats.upcoming}
                  hint="Scheduled from today onward"
                />
                <StatCard
                  icon={<CheckCircle size={20} />}
                  label="Completed Events"
                  value={customerStats.completed}
                  hint="Approved past celebrations"
                />
                <StatCard
                  icon={<Wallet size={20} />}
                  label="Planned Spend"
                  value={`₹${customerStats.totalInvestment.toLocaleString()}`}
                  hint="Active & approved bookings"
                />
              </section>
            )}

            {/* Main Content Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
              {/* 3. My Bookings / Admin Booking Requests */}
              <section
                ref={bookingsSectionRef}
                className="lg:col-span-2 bg-white/5 backdrop-blur-xl rounded-[2rem] border border-primary-500/20 shadow-2xl overflow-hidden"
              >
                <div className="px-6 py-5 border-b border-primary-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg md:text-xl font-black text-primary-200 uppercase tracking-wider">
                      {isAdmin ? 'Recent Booking Requests' : 'My Bookings'}
                    </h2>
                    <p className="text-xs text-primary-400/80 mt-0.5">
                      Showing {filteredBookings.length} of {bookings.length}{' '}
                      {bookings.length === 1 ? 'record' : 'records'}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {['All', 'Pending', 'Approved', 'Rejected'].map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setStatusFilter(status)}
                        className={`px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest border transition-all ${
                          statusFilter === status
                            ? 'bg-royal-gradient text-primary-100 border-primary-500/40'
                            : 'bg-white/5 text-primary-400 border-primary-500/15 hover:border-primary-500/40'
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>

                {actionError && (
                  <div className="mx-6 mt-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-xs font-medium">
                    {actionError}
                  </div>
                )}

                {filteredBookings.length === 0 ? (
                  <div className="p-10 md:p-16 text-center">
                    <Calendar className="mx-auto text-primary-500/40 mb-4 h-12 w-12" />
                    <p className="text-lg font-black text-primary-200 uppercase tracking-tight mb-2">
                      {bookings.length === 0 ? 'No bookings yet' : `No ${statusFilter.toLowerCase()} bookings`}
                    </p>
                    <p className="text-sm text-primary-400/80 mb-6 max-w-md mx-auto">
                      {bookings.length === 0
                        ? isAdmin
                          ? 'New customer booking requests will appear here once submitted.'
                          : 'Start by exploring venues and event professionals to schedule your first booking.'
                        : 'Try switching the status filter above to view your other bookings.'}
                    </p>
                    {!isAdmin && bookings.length === 0 && (
                      <Link
                        to="/vendors"
                        className="btn-gold inline-block font-black text-midnight px-8 py-3 rounded-xl text-xs uppercase tracking-widest"
                      >
                        Find Vendors
                      </Link>
                    )}
                  </div>
                ) : (
                  <div className="divide-y divide-primary-500/10">
                    {filteredBookings.map((booking) => (
                      <div
                        key={booking._id}
                        className="p-6 hover:bg-white/[0.03] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-5"
                      >
                        <div className="space-y-3 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest inline-flex items-center border ${
                                STATUS_STYLES[booking.status] || STATUS_STYLES.Pending
                              }`}
                            >
                              {booking.status === 'Approved' ? (
                                <CheckCircle size={12} className="mr-1.5" />
                              ) : booking.status === 'Rejected' ? (
                                <XCircle size={12} className="mr-1.5" />
                              ) : (
                                <Clock3 size={12} className="mr-1.5" />
                              )}
                              {booking.status}
                            </span>
                            <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-white/5 text-primary-300 border border-primary-500/20">
                              {booking.eventType}
                            </span>
                          </div>

                          <div>
                            <h3 className="text-lg md:text-xl font-black text-primary-100 uppercase tracking-tight">
                              {booking.venueId?.name || 'Venue Unavailable'}
                            </h3>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-primary-400 mt-1">
                              {isAdmin && booking.customerId?.name ? (
                                <span>
                                  Customer: <strong className="text-primary-200">{booking.customerId.name}</strong>
                                  {booking.customerId.email ? ` (${booking.customerId.email})` : ''}
                                </span>
                              ) : (
                                <span className="inline-flex items-center">
                                  <MapPin size={13} className="mr-1 text-primary-500" />
                                  {booking.venueId?.location || 'Location unavailable'}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-primary-300 font-semibold">
                            <span className="inline-flex items-center">
                              <Calendar size={14} className="mr-1.5 text-primary-500" />
                              {formatDate(booking.eventDate)}
                            </span>
                            <span className="inline-flex items-center">
                              <Clock size={14} className="mr-1.5 text-primary-500" />
                              {booking.eventTime}
                            </span>
                            <span className="inline-flex items-center">
                              <Users size={14} className="mr-1.5 text-primary-500" />
                              {booking.guestCount} Guests
                            </span>
                          </div>

                          {Array.isArray(booking.servicesSelected) && booking.servicesSelected.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {booking.servicesSelected.map((service) => (
                                <span
                                  key={service._id || service.name}
                                  className="bg-primary-500/5 text-primary-300 px-2.5 py-1 rounded-full border border-primary-500/15 text-[10px] font-medium"
                                >
                                  {service.name}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="sm:text-right flex sm:flex-col items-center sm:items-end justify-between gap-3 shrink-0 pt-4 sm:pt-0 border-t sm:border-t-0 border-primary-500/10">
                          <div>
                            <div className="text-[10px] font-black text-primary-500 uppercase tracking-widest">
                              Total Amount
                            </div>
                            <div className="text-2xl md:text-3xl font-black text-primary-200 tracking-tight">
                              ₹{(booking.totalAmount || 0).toLocaleString()}
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-2 justify-end">
                            {!isAdmin && booking.venueId?._id && (
                              <Link
                                to={`/vendors/${booking.venueId._id}`}
                                className="px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest text-primary-200 bg-white/5 hover:bg-white/10 border border-primary-500/20 transition-all"
                              >
                                View Venue
                              </Link>
                            )}
                            {!isAdmin && booking.status === 'Pending' && (
                              <button
                                type="button"
                                onClick={() => handleCancel(booking._id)}
                                className="px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest text-red-400 hover:text-red-100 border border-red-500/25 hover:bg-red-500/25 transition-all"
                              >
                                Cancel
                              </button>
                            )}
                            {isAdmin && booking.status === 'Pending' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleAdminStatusUpdate(booking._id, 'Approved')}
                                  className="px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest text-green-400 hover:text-green-100 border border-green-500/25 hover:bg-green-500/25 transition-all"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAdminStatusUpdate(booking._id, 'Rejected')}
                                  className="px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest text-red-400 hover:text-red-100 border border-red-500/25 hover:bg-red-500/25 transition-all"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Sidebar: Quick Actions, Popular Events (Admin), & Recent Activity */}
              <aside className="space-y-6">
                {/* 4. Quick Actions */}
                <div className="bg-white/5 backdrop-blur-xl rounded-[2rem] border border-primary-500/20 p-6 shadow-2xl">
                  <h2 className="text-sm font-black text-primary-200 uppercase tracking-widest mb-4">
                    Quick Actions
                  </h2>
                  <div className="space-y-3">
                    <Link
                      to="/vendors"
                      className="w-full flex items-center justify-between p-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-primary-500/15 hover:border-primary-500/40 transition-all text-sm font-bold text-primary-100"
                    >
                      <span className="inline-flex items-center gap-3">
                        <Compass size={16} className="text-primary-500" />
                        Explore Vendors
                      </span>
                      <ArrowRight size={14} className="text-primary-400" />
                    </Link>

                    <button
                      type="button"
                      onClick={scrollToBookings}
                      className="w-full flex items-center justify-between p-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-primary-500/15 hover:border-primary-500/40 transition-all text-sm font-bold text-primary-100 text-left"
                    >
                      <span className="inline-flex items-center gap-3">
                        <Calendar size={16} className="text-primary-500" />
                        {isAdmin ? 'View All Requests' : 'View My Bookings'}
                      </span>
                      <ArrowRight size={14} className="text-primary-400" />
                    </button>

                    <Link
                      to="/categories"
                      className="w-full flex items-center justify-between p-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-primary-500/15 hover:border-primary-500/40 transition-all text-sm font-bold text-primary-100"
                    >
                      <span className="inline-flex items-center gap-3">
                        <Grid size={16} className="text-primary-500" />
                        Browse Categories
                      </span>
                      <ArrowRight size={14} className="text-primary-400" />
                    </Link>

                    {isAdmin && (
                      <Link
                        to="/admin"
                        className="w-full flex items-center justify-between p-3.5 rounded-xl bg-primary-500/10 hover:bg-primary-500/20 border border-primary-500/30 transition-all text-sm font-bold text-primary-200"
                      >
                        <span className="inline-flex items-center gap-3">
                          <Shield size={16} className="text-primary-400" />
                          Manage Vendors & Users
                        </span>
                        <ArrowRight size={14} className="text-primary-300" />
                      </Link>
                    )}
                  </div>
                </div>

                {/* Admin Popular Event Types */}
                {isAdmin && adminStats?.popularEvents?.length > 0 && (
                  <div className="bg-white/5 backdrop-blur-xl rounded-[2rem] border border-primary-500/20 p-6 shadow-2xl">
                    <h2 className="text-sm font-black text-primary-200 uppercase tracking-widest mb-4">
                      Top Event Categories
                    </h2>
                    <div className="space-y-3">
                      {adminStats.popularEvents.map((item) => (
                        <div
                          key={item._id}
                          className="flex items-center justify-between px-4 py-3 rounded-xl bg-white/[0.03] border border-primary-500/10"
                        >
                          <span className="text-xs font-bold text-primary-100">{item._id}</span>
                          <span className="text-xs font-black text-primary-400">
                            {item.count} {item.count === 1 ? 'booking' : 'bookings'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 5. Recent Activity */}
                <div className="bg-white/5 backdrop-blur-xl rounded-[2rem] border border-primary-500/20 p-6 shadow-2xl">
                  <h2 className="text-sm font-black text-primary-200 uppercase tracking-widest mb-4 inline-flex items-center gap-2">
                    <Activity size={16} className="text-primary-500" />
                    Recent Activity
                  </h2>
                  {recentActivity.length === 0 ? (
                    <p className="text-xs text-primary-400/70">
                      No booking activity recorded yet.
                    </p>
                  ) : (
                    <ul className="space-y-4">
                      {recentActivity.map((item) => (
                        <li
                          key={item._id}
                          className="border-l-2 border-primary-500/30 pl-4 py-0.5 space-y-1"
                        >
                          <div className="text-xs font-bold text-primary-100">
                            {item.eventType} — {item.venueId?.name || 'Venue'}
                          </div>
                          <div className="text-[11px] text-primary-400/90">
                            Status:{' '}
                            <span className="font-bold text-primary-200">{item.status}</span>
                            {isAdmin && item.customerId?.name ? ` • ${item.customerId.name}` : ''}
                          </div>
                          <div className="text-[10px] text-primary-500/70 uppercase tracking-wider">
                            Updated {formatDate(item.updatedAt || item.createdAt || item.eventDate)}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </aside>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const StatCard = ({ icon, label, value, hint, accent = 'text-primary-200' }) => (
  <div className="bg-white/5 backdrop-blur-xl border border-primary-500/20 rounded-[1.5rem] p-5 md:p-6 shadow-xl">
    <div className="flex items-center justify-between mb-3">
      <div className="p-2.5 rounded-xl bg-primary-500/10 text-primary-400 border border-primary-500/20">
        {icon}
      </div>
      <span className="text-[10px] font-black uppercase tracking-widest text-primary-400/70">
        {label}
      </span>
    </div>
    <div className={`text-3xl font-black tracking-tight ${accent}`}>{value}</div>
    {hint && <p className="text-xs text-primary-400/75 mt-1">{hint}</p>}
  </div>
);

export default Dashboard;
