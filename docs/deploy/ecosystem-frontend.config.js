module.exports = {
  apps: [{
    name: 'autonomous-frontend',
    script: 'server.js',
    cwd: '/var/www/autonomous-frontend',
    instances: 1,
    exec_mode: 'fork',
    autorestart: true,
    max_restarts: 10,
    restart_delay: 5000,
    watch: false,
    env: {
      NODE_ENV: 'production',
      PORT: 3000,
      HOSTNAME: '0.0.0.0'
    },
    max_memory_restart: '500M',
    error_file: '/var/log/pm2/autonomous-frontend-error.log',
    out_file: '/var/log/pm2/autonomous-frontend-out.log',
    merge_logs: true,
    time: true,
    kill_timeout: 5000,
    listen_timeout: 10000
  }]
};
