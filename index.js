const mc = require('minecraft-protocol');
const express = require('express');
const app = express();

// Use Render's assigned PORT first (prevents 502 Bad Gateway on Render), fallback to 3000
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => res.send('PvP_Practice_Bot is online and registered!'));
app.listen(PORT, () => console.log(`Keep-alive web server running on port ${PORT}`));

// Prevent any unhandled error from crashing Render & causing 502 errors
process.on('uncaughtException', (err) => {
  console.log('Uncaught error prevented crash:', err.message);
});

process.on('unhandledRejection', (err) => {
  console.log('Unhandled rejection prevented crash:', err);
});

let isReconnecting = false;

function scheduleReconnect() {
  if (isReconnecting) return;
  isReconnecting = true;
  console.log('Connection closed. Retrying in 15 seconds...');
  setTimeout(() => {
    isReconnecting = false;
    startBot();
  }, 15000);
}

function startBot() {
  let client;
  try {
    client = mc.createClient({
      host: 'blockyharbor726.mcsh.gg',
      port: 25565,
      username: 'PvP_Practice_Bot',
      version: '26.1',
      auth: 'offline'
    });
  } catch (err) {
    console.log('Client start error:', err.message);
    scheduleReconnect();
    return;
  }

  let swingTimer;
  let loggedInSent = false;

  function sendCommand(cmd) {
    try {
      if (typeof client.chat === 'function') {
        client.chat('/' + cmd);
      } else {
        client.write('chat_command_signed', {
          command: cmd,
          timestamp: BigInt(Date.now()),
          salt: 0n,
          argumentSignatures: [],
          messageCount: 0,
          acknowledged: Buffer.alloc(3)
        });
      }
    } catch (err) {
      console.log('Command send error:', err.message);
    }
  }

  function triggerLogin() {
    if (loggedInSent) return;
    loggedInSent = true;
    setTimeout(() => {
      sendCommand('login 12345678');
      console.log('Login command sent!');
    }, 3000);
  }

  client.on('player_position', (packet) => {
    try {
      if (packet.teleportId !== undefined) {
        client.write('teleport_confirm', { teleportId: packet.teleportId });
      }
    } catch (err) {
      console.log('Teleport confirm error:', err.message);
    }
    triggerLogin();
  });

  client.on('player_combat_kill', (packet) => {
    if (packet.playerId === client.entityId) {
      console.log('Bot died! Respawning...');
      setTimeout(() => {
        try {
          client.write('client_command', { action: 0 });
        } catch (err) {
          console.log('Respawn write error:', err.message);
        }
      }, 1500);
    }
  });

  client.on('update_health', (packet) => {
    if (packet.health <= 0) {
      setTimeout(() => {
        try {
          client.write('client_command', { action: 0 });
        } catch (err) {
          console.log('Respawn write error:', err.message);
        }
      }, 1500);
    }
  });

  client.on('respawn', () => {
    console.log('Bot respawned! Warping back to pvp...');
    setTimeout(() => {
      sendCommand('warp pvp');
    }, 2000);
  });

  client.on('login', () => {
    console.log('Bot successfully joined blockyharbor726.mcsh.gg!');
    triggerLogin();

    clearInterval(swingTimer);
    swingTimer = setInterval(() => {
      try {
        client.write('arm_animation', { hand: 0 });
      } catch (err) {
        console.log('Swing write error:', err.message);
      }
    }, 10000);
  });

  client.on('kick_disconnect', (packet) => {
    console.log('Kicked from server:', packet.reason);
  });

  client.on('disconnect', (packet) => {
    console.log('Disconnected:', packet.reason);
  });

  client.on('end', () => {
    clearInterval(swingTimer);
    scheduleReconnect();
  });

  client.on('error', (err) => {
    console.log('Connection status:', err.message);
  });
}

startBot();
