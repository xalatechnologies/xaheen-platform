"""
Terminal WebSocket endpoint.

Provides PTY terminal access via WebSocket for Claude agent sessions.
Uses xterm.js on frontend.
"""

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Depends
from typing import Dict
import asyncio
import os
import pty
import select
import struct
import fcntl
import termios
import subprocess
from pathlib import Path

router = APIRouter()

# Active terminal sessions
terminal_sessions: Dict[str, dict] = {}


@router.websocket("/ws/terminal/{spec_id}")
async def terminal_websocket(websocket: WebSocket, spec_id: str):
    """
    WebSocket endpoint for terminal access.

    Spawns a PTY and streams I/O to/from the WebSocket.

    Args:
        websocket: WebSocket connection
        spec_id: Spec ID for context
    """
    await websocket.accept()

    # Get backend directory
    backend_dir = Path(__file__).parent.parent.parent.parent / "apps" / "backend"

    # Spawn PTY with Python backend environment
    master_fd, slave_fd = pty.openpty()

    try:
        # Start shell in backend directory
        process = subprocess.Popen(
            ["/bin/bash"],
            stdin=slave_fd,
            stdout=slave_fd,
            stderr=slave_fd,
            cwd=backend_dir,
            preexec_fn=os.setsid,
            env={**os.environ, "SPEC_ID": spec_id}
        )

        # Set non-blocking
        fcntl.fcntl(master_fd, fcntl.F_SETFL, os.O_NONBLOCK)

        # Store session
        session_id = f"{spec_id}-{websocket.client.host}"
        terminal_sessions[session_id] = {
            "master_fd": master_fd,
            "process": process,
            "websocket": websocket
        }

        # Send initial prompt
        await websocket.send_text(f"\r\n[Terminal for spec: {spec_id}]\r\n")
        await websocket.send_text(f"[Backend dir: {backend_dir}]\r\n\r\n")

        # Start I/O loops
        read_task = asyncio.create_task(read_from_pty(master_fd, websocket))
        write_task = asyncio.create_task(write_to_pty(master_fd, websocket))

        # Wait for either task to complete
        done, pending = await asyncio.wait(
            [read_task, write_task],
            return_when=asyncio.FIRST_COMPLETED
        )

        # Cancel remaining tasks
        for task in pending:
            task.cancel()

    except WebSocketDisconnect:
        pass
    finally:
        # Cleanup
        if session_id in terminal_sessions:
            del terminal_sessions[session_id]

        try:
            process.kill()
            process.wait(timeout=1)
        except:
            pass

        os.close(master_fd)
        os.close(slave_fd)


async def read_from_pty(master_fd: int, websocket: WebSocket):
    """
    Read output from PTY and send to WebSocket.

    Args:
        master_fd: PTY master file descriptor
        websocket: WebSocket connection
    """
    try:
        while True:
            # Wait for data with timeout
            readable, _, _ = select.select([master_fd], [], [], 0.1)

            if readable:
                try:
                    data = os.read(master_fd, 1024)
                    if data:
                        await websocket.send_bytes(data)
                    else:
                        break  # EOF
                except OSError:
                    break
            else:
                # Check if WebSocket still connected
                await asyncio.sleep(0.1)

    except Exception as e:
        print(f"PTY read error: {e}")


async def write_to_pty(master_fd: int, websocket: WebSocket):
    """
    Read input from WebSocket and write to PTY.

    Args:
        master_fd: PTY master file descriptor
        websocket: WebSocket connection
    """
    try:
        while True:
            message = await websocket.receive()

            if "text" in message:
                data = message["text"].encode()
            elif "bytes" in message:
                data = message["bytes"]
            else:
                continue

            # Handle terminal resize messages
            if data.startswith(b"\x1b[8;"):
                # Parse resize: \x1b[8;{rows};{cols}t
                try:
                    parts = data.decode().split(';')
                    rows = int(parts[1])
                    cols = int(parts[2].rstrip('t'))

                    # Set terminal size
                    winsize = struct.pack("HHHH", rows, cols, 0, 0)
                    fcntl.ioctl(master_fd, termios.TIOCSWINSZ, winsize)
                except:
                    pass
            else:
                # Write to PTY
                os.write(master_fd, data)

    except WebSocketDisconnect:
        pass
    except Exception as e:
        print(f"PTY write error: {e}")
