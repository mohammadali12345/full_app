import { useEffect, useState } from "react";
import { api } from "../api/client";
import { motion } from "framer-motion";

interface PushNotification {
  id: string;
  title: string;
  message: string;
  sentAt: string;
  userId?: string;
  success: boolean;
  error?: string;
  audience?: string;
  category?: string;
  delivered?: number;
  opened?: number;
}

interface NotificationTemplate {
  id: string;
  name: string;
  title: string;
  message: string;
  category: 'promotion' | 'order' | 'loyalty' | 'general' | 'abandoned_cart' | 'back_in_stock' | 'flash_sale' | 'birthday' | 'anniversary' | 'review_request';
  audience: 'all' | 'loyalty' | 'recent' | 'high_value' | 'inactive' | 'new_users';
  icon?: string;
  priority?: 'high' | 'normal' | 'low';
}

interface PushStats {
  totalSent: number;
  totalDelivered: number;
  totalOpened: number;
  openRate: number;
  deliveryRate: number;
}

export default function Push() {
  const [notifications, setNotifications] = useState<PushNotification[]>([]);
  const [templates, setTemplates] = useState<NotificationTemplate[]>([]);
  const [stats, setStats] = useState<PushStats | null>(null);
  const [loading, setLoading] = useState(true);

  // New notification form
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [targetUsers, setTargetUsers] = useState<'all' | 'loyalty' | 'recent' | 'high_value' | 'inactive' | 'new_users'>('all');
  const [selectedTemplate, setSelectedTemplate] = useState("");
  const [category, setCategory] = useState<'promotion' | 'order' | 'loyalty' | 'general' | 'abandoned_cart' | 'back_in_stock' | 'flash_sale' | 'birthday' | 'anniversary' | 'review_request'>('general');
  const [priority, setPriority] = useState<'high' | 'normal' | 'low'>('normal');
  const [scheduleTime, setScheduleTime] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [actionUrl, setActionUrl] = useState("");

  useEffect(() => {
    loadNotifications();
    loadTemplates();
    loadStats();
  }, []);

  const loadNotifications = async () => {
    try {
      const response = await api.get("/admin/push/history");
      setNotifications(response.data);
    } catch (error) {
      console.error("Failed to load notifications:", error);
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async () => {
    try {
      // Mock stats - replace with actual API call
      setStats({
        totalSent: 1250,
        totalDelivered: 1180,
        totalOpened: 425,
        openRate: 36.0,
        deliveryRate: 94.4
      });
    } catch (error) {
      console.error("Failed to load stats:", error);
    }
  };

  const loadTemplates = async () => {
    // Comprehensive templates for different scenarios
    setTemplates([
      // PROMOTIONAL TEMPLATES
      {
        id: "flash_sale",
        name: "Flash Sale Alert",
        title: "⚡ Flash Sale - 50% Off Everything!",
        message: "Limited time! Get 50% off all skincare products. Ends in 2 hours!",
        category: "flash_sale",
        audience: "all",
        icon: "⚡",
        priority: "high"
      },
      {
        id: "new_arrival",
        name: "New Product Launch",
        title: "✨ New Arrival: Premium Face Serum",
        message: "Discover our latest anti-aging serum with 24K gold. Limited stock!",
        category: "promotion",
        audience: "loyalty",
        icon: "✨",
        priority: "normal"
      },
      {
        id: "back_in_stock",
        name: "Back in Stock Alert",
        title: "🎉 Your Favorite is Back!",
        message: "The Vitamin C Serum you've been waiting for is now available!",
        category: "back_in_stock",
        audience: "all",
        icon: "🎉",
        priority: "normal"
      },

      // LOYALTY & ENGAGEMENT TEMPLATES
      {
        id: "loyalty_points",
        name: "Loyalty Points Earned",
        title: "🎁 You earned 150 points!",
        message: "Great purchase! You now have 1,250 points. Redeem for rewards!",
        category: "loyalty",
        audience: "loyalty",
        icon: "🎁",
        priority: "normal"
      },
      {
        id: "tier_upgrade",
        name: "Tier Upgrade",
        title: "🌟 Congratulations! You're now Gold Member",
        message: "You've unlocked exclusive perks: free shipping, early access, and more!",
        category: "loyalty",
        audience: "loyalty",
        icon: "🌟",
        priority: "high"
      },
      {
        id: "points_expiring",
        name: "Points Expiring Soon",
        title: "⏰ Your points expire in 7 days",
        message: "Don't lose your hard-earned points! Redeem them now for amazing rewards.",
        category: "loyalty",
        audience: "loyalty",
        icon: "⏰",
        priority: "high"
      },

      // ORDER & SHIPPING TEMPLATES
      {
        id: "order_confirmed",
        name: "Order Confirmation",
        title: "✅ Order Confirmed",
        message: "Thank you! Your order #12345 is being prepared. Track your shipment.",
        category: "order",
        audience: "all",
        icon: "✅",
        priority: "normal"
      },
      {
        id: "order_shipped",
        name: "Order Shipped",
        title: "📦 Your order is on the way!",
        message: "Your FaceShine order has shipped! Expected delivery: Tomorrow",
        category: "order",
        audience: "all",
        icon: "📦",
        priority: "normal"
      },
      {
        id: "order_delivered",
        name: "Order Delivered",
        title: "🎉 Your order has arrived!",
        message: "Your FaceShine products are ready for pickup. Enjoy your new skincare routine!",
        category: "order",
        audience: "all",
        icon: "🎉",
        priority: "normal"
      },

      // CART ABANDONMENT & RECOVERY
      {
        id: "cart_abandoned",
        name: "Cart Abandonment",
        title: "🛒 Don't forget your items!",
        message: "You have 3 items in your cart. Complete your order and get free shipping!",
        category: "abandoned_cart",
        audience: "all",
        icon: "🛒",
        priority: "normal"
      },
      {
        id: "cart_discount",
        name: "Cart Discount Offer",
        title: "💰 Special offer just for you!",
        message: "Complete your order now and get 15% off + free shipping. Limited time!",
        category: "abandoned_cart",
        audience: "all",
        icon: "💰",
        priority: "high"
      },

      // PERSONAL & SPECIAL OCCASIONS
      {
        id: "birthday",
        name: "Birthday Special",
        title: "🎂 Happy Birthday!",
        message: "Celebrate with us! Get 25% off your entire order + a free gift!",
        category: "birthday",
        audience: "loyalty",
        icon: "🎂",
        priority: "high"
      },
      {
        id: "anniversary",
        name: "Anniversary Special",
        title: "💝 Anniversary Celebration",
        message: "Thanks for being with us for 2 years! Enjoy exclusive member benefits.",
        category: "anniversary",
        audience: "loyalty",
        icon: "💝",
        priority: "normal"
      },

      // REVIEW & FEEDBACK
      {
        id: "review_request",
        name: "Review Request",
        title: "⭐ How was your experience?",
        message: "We'd love your feedback! Rate your recent purchase and help others choose.",
        category: "review_request",
        audience: "all",
        icon: "⭐",
        priority: "low"
      },

      // GENERAL ENGAGEMENT
      {
        id: "welcome",
        name: "Welcome Message",
        title: "👋 Welcome to FaceShine!",
        message: "Get started with 100 bonus points. Explore our premium skincare collection!",
        category: "general",
        audience: "new_users",
        icon: "👋",
        priority: "normal"
      },
      {
        id: "seasonal",
        name: "Seasonal Promotion",
        title: "🌸 Spring Skincare Collection",
        message: "Refresh your routine with our new spring collection. Light, hydrating formulas!",
        category: "promotion",
        audience: "all",
        icon: "🌸",
        priority: "normal"
      },
      {
        id: "inactive_user",
        name: "Win Back Campaign",
        title: "💙 We miss you!",
        message: "Come back and discover what's new. Get 20% off your next order!",
        category: "general",
        audience: "inactive",
        icon: "💙",
        priority: "normal"
      }
    ]);
  };

  const sendNotification = async () => {
    if (!title || !message) {
      alert("Please fill in title and message");
      return;
    }

    try {
      await api.post("/admin/push/broadcast", {
        title,
        body: message,
        data: {
          category,
          priority,
          actionUrl,
          imageUrl,
          audience: targetUsers
        }
      });

      // Reset form
      setTitle("");
      setMessage("");
      setTargetUsers('all');
      setCategory('general');
      setPriority('normal');
      setScheduleTime("");
      setImageUrl("");
      setActionUrl("");
      setSelectedTemplate("");

      // Reload notifications and stats
      await loadNotifications();
      await loadStats();

      alert("Notification sent successfully!");
    } catch (error) {
      console.error("Failed to send notification:", error);
      alert("Failed to send notification");
    }
  };

  const scheduleNotification = async () => {
    if (!title || !message || !scheduleTime) {
      alert("Please fill in title, message, and schedule time");
      return;
    }

    const scheduleDate = new Date(scheduleTime);
    const now = new Date();

    if (scheduleDate <= now) {
      alert("Schedule time must be in the future");
      return;
    }

    // For now, just show a confirmation and store in localStorage
    // In the future, this would connect to a real scheduling system
    const scheduledNotification = {
      id: Date.now().toString(),
      title,
      body: message,
      scheduledFor: scheduleDate.toISOString(),
      data: {
        category,
        priority,
        actionUrl,
        imageUrl,
        audience: targetUsers
      },
      status: 'scheduled'
    };

    // Store in localStorage for now
    const existingScheduled = JSON.parse(localStorage.getItem('scheduledNotifications') || '[]');
    existingScheduled.push(scheduledNotification);
    localStorage.setItem('scheduledNotifications', JSON.stringify(existingScheduled));

    // Reset form
    setTitle("");
    setMessage("");
    setTargetUsers('all');
    setCategory('general');
    setPriority('normal');
    setScheduleTime("");
    setImageUrl("");
    setActionUrl("");
    setSelectedTemplate("");

    alert(`Notification scheduled for ${scheduleDate.toLocaleString()}!\n\nNote: This is a demo version. In production, this would be stored in the database and sent automatically at the scheduled time.`);
  };

  const useTemplate = (template: NotificationTemplate) => {
    setTitle(template.title);
    setMessage(template.message);
    setCategory(template.category);
    setTargetUsers(template.audience);
    setPriority(template.priority || 'normal');
    setSelectedTemplate(template.id);
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'promotion': return 'bg-orange-100 text-orange-800';
      case 'loyalty': return 'bg-purple-100 text-purple-800';
      case 'order': return 'bg-blue-100 text-blue-800';
      case 'abandoned_cart': return 'bg-red-100 text-red-800';
      case 'back_in_stock': return 'bg-green-100 text-green-800';
      case 'flash_sale': return 'bg-yellow-100 text-yellow-800';
      case 'birthday': return 'bg-pink-100 text-pink-800';
      case 'anniversary': return 'bg-indigo-100 text-indigo-800';
      case 'review_request': return 'bg-amber-100 text-amber-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'bg-red-100 text-red-800';
      case 'normal': return 'bg-blue-100 text-blue-800';
      case 'low': return 'bg-gray-100 text-gray-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getAudienceDescription = (audience: string) => {
    switch (audience) {
      case 'all': return 'All Users';
      case 'loyalty': return 'Loyalty Members';
      case 'recent': return 'Recent Customers';
      case 'high_value': return 'High Value Customers';
      case 'inactive': return 'Inactive Users';
      case 'new_users': return 'New Users';
      default: return 'All Users';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Push Notifications Dashboard</h1>
          <p className="text-sm text-gray-600 mt-1">
            Send push notifications to mobile app users. This is an app-specific feature for engaging users.
          </p>
        </div>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <motion.div
          className="bg-white rounded-lg border border-gray-200 p-6"
          whileHover={{ y: -2 }}
          transition={{ type: "spring", stiffness: 320, damping: 22 }}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Sent</p>
              <p className="text-2xl font-semibold text-gray-900">{stats?.totalSent || 0}</p>
            </div>
            <div className="bg-blue-100 p-3 rounded-lg">
              <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
            </div>
          </div>
        </motion.div>

        <motion.div
          className="bg-white rounded-lg border border-gray-200 p-6"
          whileHover={{ y: -2 }}
          transition={{ type: "spring", stiffness: 320, damping: 22 }}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Delivered</p>
              <p className="text-2xl font-semibold text-green-600">{stats?.totalDelivered || 0}</p>
            </div>
            <div className="bg-green-100 p-3 rounded-lg">
              <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          </div>
          <p className="text-sm text-green-600 mt-2">{stats?.deliveryRate || 0}% delivery rate</p>
        </motion.div>

        <motion.div
          className="bg-white rounded-lg border border-gray-200 p-6"
          whileHover={{ y: -2 }}
          transition={{ type: "spring", stiffness: 320, damping: 22 }}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Opened</p>
              <p className="text-2xl font-semibold text-purple-600">{stats?.totalOpened || 0}</p>
            </div>
            <div className="bg-purple-100 p-3 rounded-lg">
              <svg className="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
            </div>
          </div>
          <p className="text-sm text-purple-600 mt-2">{stats?.openRate || 0}% open rate</p>
        </motion.div>

        <motion.div
          className="bg-white rounded-lg border border-gray-200 p-6"
          whileHover={{ y: -2 }}
          transition={{ type: "spring", stiffness: 320, damping: 22 }}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active Campaigns</p>
              <p className="text-2xl font-semibold text-orange-600">3</p>
            </div>
            <div className="bg-orange-100 p-3 rounded-lg">
              <svg className="w-6 h-6 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
          </div>
          <p className="text-sm text-orange-600 mt-2">Running now</p>
        </motion.div>
      </div>

      {/* Enhanced Send New Notification */}
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold text-gray-900">Create New Campaign</h3>
          <div className="flex items-center gap-2">
            <span className={`px-2 py-1 rounded-full text-xs font-medium ${getPriorityColor(priority)}`}>
              {priority.toUpperCase()} Priority
            </span>
            <span className={`px-2 py-1 rounded-full text-xs font-medium ${getCategoryColor(category)}`}>
              {category.replace('_', ' ').toUpperCase()}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Form */}
          <div className="lg:col-span-2 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Title *</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="Notification title"
                  maxLength={50}
                />
                <p className="text-xs text-gray-500 mt-1">{title.length}/50 characters</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as any)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="general">General</option>
                  <option value="promotion">Promotion</option>
                  <option value="loyalty">Loyalty</option>
                  <option value="order">Order Update</option>
                  <option value="abandoned_cart">Cart Abandonment</option>
                  <option value="back_in_stock">Back in Stock</option>
                  <option value="flash_sale">Flash Sale</option>
                  <option value="birthday">Birthday</option>
                  <option value="anniversary">Anniversary</option>
                  <option value="review_request">Review Request</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Message *</label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 h-24"
                placeholder="Notification message"
                maxLength={200}
              />
              <p className="text-xs text-gray-500 mt-1">{message.length}/200 characters</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Target Audience</label>
                <select
                  value={targetUsers}
                  onChange={(e) => setTargetUsers(e.target.value as any)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="all">All Users</option>
                  <option value="loyalty">Loyalty Members</option>
                  <option value="recent">Recent Customers</option>
                  <option value="high_value">High Value Customers</option>
                  <option value="inactive">Inactive Users</option>
                  <option value="new_users">New Users</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as any)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Action URL (Optional)</label>
                <input
                  type="url"
                  value={actionUrl}
                  onChange={(e) => setActionUrl(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="https://example.com/deep-link"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Image URL (Optional)</label>
                <input
                  type="url"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="https://example.com/image.jpg"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Schedule Time (Optional)</label>
              <input
                type="datetime-local"
                value={scheduleTime}
                onChange={(e) => setScheduleTime(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                min={new Date().toISOString().slice(0, 16)}
              />
              <p className="text-xs text-gray-500 mt-1">Leave empty to send immediately</p>
            </div>

            <div className="flex items-center gap-4">
              <button
                onClick={sendNotification}
                disabled={!title || !message}
                className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 px-6 py-2 rounded-lg text-sm font-medium text-white transition-colors flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                </svg>
                Send Now
              </button>

              <button
                onClick={scheduleNotification}
                disabled={!title || !message || !scheduleTime}
                className="bg-gray-600 hover:bg-gray-700 disabled:bg-gray-400 px-6 py-2 rounded-lg text-sm font-medium text-white transition-colors flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                Schedule
              </button>
            </div>
          </div>

          {/* Enhanced Templates */}
          <div>
            <h4 className="text-sm font-medium text-gray-900 mb-3">Quick Templates</h4>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {templates.map((template) => (
                <motion.div
                  key={template.id}
                  className={`p-3 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors ${selectedTemplate === template.id ? 'border-blue-500 bg-blue-50' : 'border-gray-200'
                    }`}
                  onClick={() => useTemplate(template)}
                  whileHover={{ scale: 1.02 }}
                  transition={{ type: "spring", stiffness: 300, damping: 20 }}
                >
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{template.icon}</span>
                      <div className="font-medium text-gray-900 text-sm">{template.name}</div>
                    </div>
                    <div className="flex gap-1">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${getCategoryColor(template.category)}`}>
                        {template.category.replace('_', ' ')}
                      </span>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${getPriorityColor(template.priority || 'normal')}`}>
                        {template.priority || 'normal'}
                      </span>
                    </div>
                  </div>
                  <div className="text-xs text-gray-600 mb-1">{template.title}</div>
                  <div className="text-xs text-gray-500">{template.message}</div>
                  <div className="text-xs text-gray-400 mt-1">Audience: {getAudienceDescription(template.audience)}</div>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Enhanced Notification History */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">Campaign History</h3>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Campaign</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Category</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Audience</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Sent</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Delivered</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Opened</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Open Rate</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {notifications.map((notification) => (
                <motion.tr
                  key={notification.id}
                  className="hover:bg-gray-50 transition-colors"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div>
                      <div className="text-sm font-medium text-gray-900">{notification.title}</div>
                      <div className="text-sm text-gray-500">{notification.message}</div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${getCategoryColor(notification.category || 'general')}`}>
                      {notification.category?.replace('_', ' ') || 'General'}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {getAudienceDescription(notification.audience || 'all')}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {new Date(notification.sentAt).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {notification.delivered || 'N/A'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {notification.opened || 'N/A'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {notification.delivered && notification.opened
                      ? `${((notification.opened / notification.delivered) * 100).toFixed(1)}%`
                      : 'N/A'
                    }
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`px-2 py-1 rounded-full text-sm font-medium ${notification.success
                      ? 'bg-green-100 text-green-800'
                      : 'bg-red-100 text-red-800'
                      }`}>
                      {notification.success ? 'Delivered' : 'Failed'}
                    </span>
                    {notification.error && (
                      <div className="text-xs text-red-600 mt-1">{notification.error}</div>
                    )}
                  </td>
                </motion.tr>
              ))}
              {notifications.length === 0 && !loading && (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <svg className="w-12 h-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                      </svg>
                      <div className="text-lg font-medium text-gray-900">No campaigns yet</div>
                      <div className="text-sm text-gray-500">Create your first push notification campaign above.</div>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {loading && (
        <div className="text-center py-8 text-gray-500">
          <div className="flex items-center justify-center gap-2">
            <svg className="animate-spin h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            Loading campaigns...
          </div>
        </div>
      )}
    </div>
  );
}