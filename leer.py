import urllib.request
import urllib.error
import json

# La URL exacta que está intentando cargar tu JS
URL = "http://169.58.224.115:7500/api/velas?simbolo=AAPLB%2FUSDT&tf=1d"

print("="*60)
print(f"🔍 Probando URL: {URL}")
print("="*60)

try:
    req = urllib.request.Request(URL)
    with urllib.request.urlopen(req, timeout=10) as response:
        print(f"✅ HTTP Status: {response.status}")
        print(f"Headers: {dict(response.headers)}")
        
        body = response.read().decode('utf-8')
        try:
            data = json.loads(body)
            print("\n📦 Respuesta JSON:")
            print(json.dumps(data, indent=2)[:1000]) # Mostrar solo los primeros 1000 caracteres
        except json.JSONDecodeError:
            print("\n⚠️ Respuesta no es JSON. Cuerpo crudo:")
            print(body[:1000])

except urllib.error.HTTPError as e:
    print(f"❌ HTTP Error: {e.code} - {e.reason}")
    print("\nHeaders de la respuesta:")
    print(dict(e.headers))
    print("\nCuerpo del error:")
    body = e.read().decode('utf-8', errors='replace')
    print(body[:2000])

except Exception as e:
    print(f"❌ Error de conexión: {type(e).__name__} - {e}")