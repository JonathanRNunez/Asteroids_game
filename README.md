# Asteroids — 800×600

Juego clásico de Asteroids en un único Canvas: sin dependencias, sin build, sin assets externos.

## Ejecutar

Abre `index.html` directamente en el navegador (funciona desde `file://`) o sirve la carpeta:

```bash
python -m http.server 8000
```

y visita `http://localhost:8000`.

## Controles

| Tecla | Acción |
| --- | --- |
| `←` `→` / `A` `D` | Girar |
| `↑` / `W` | Propulsar |
| `Espacio` | Disparar (mantener para fuego continuo) |
| `P` / `Esc` | Pausa |
| `M` | Silenciar |
| `Enter` | Empezar / reiniciar |

## Detalles

- Canvas lógico de **800×600**, escalado responsivamente por CSS sin deformarse.
- Física con inercia, wrap-around en los bordes y asteroides que se parten en dos.
- Oleadas progresivas, 3 vidas, invulnerabilidad tras reaparecer y récord en `localStorage`.
- Sonido sintetizado con Web Audio API: no hay archivos de audio.
- Licencia GPL-3.0 (ver `LICENSE`).
