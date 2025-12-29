module.exports = {
  apps: [{
    name: 'autonomous-backend',
    script: 'venv/bin/uvicorn',
    args: 'server:app --host 0.0.0.0 --port 8001',
    cwd: '/var/www/autonomous-backend',
    instances: 1,
    exec_mode: 'fork',
    autorestart: true,
    max_restarts: 10,
    restart_delay: 5000,
    watch: false,
    env: {
      NODE_ENV: 'production',
      PYTHONUNBUFFERED: '1'
    },
    max_memory_restart: '1G',
    error_file: '/var/log/pm2/autonomous-backend-error.log',
    out_file: '/var/log/pm2/autonomous-backend-out.log',
    merge_logs: true,
    time: true,
    kill_timeout: 5000,
    listen_timeout: 10000
  }]
};
