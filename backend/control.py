import sys
import requests
import os

API_URL = os.getenv("API_URL", "http://localhost:8000/api/system/mode")

def main():
    if len(sys.argv) < 2:
        print("Usage: python control.py [start|stop|restart]")
        return

    command = sys.argv[1].lower()
    if command not in ["start", "stop", "restart"]:
        print("Invalid command. Use start, stop, or restart.")
        return
    
    mode_map = {"start": "play", "stop": "stop", "restart": "restart"}
    mode = mode_map[command]

    try:
        response = requests.post(f"{API_URL}/{mode}")
        if response.status_code == 200:
            print(f"✅ Engine command '{command}' sent successfully.")
            data = response.json()
            print(f"Status: {data.get('status', 'ok')}")
        else:
            print(f"❌ Error: {response.status_code} - {response.text}")
    except Exception as e:
        print(f"❌ Failed to connect to backend: {e}")
        print("Make sure the backend server is running (uvicorn main:app).")

if __name__ == "__main__":
    main()
