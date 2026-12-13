# Cómo colaborar

Gracias por echar una mano. Se puede ayudar avisando de un fallo, proponiendo una idea o enviando código.

## Fallos e ideas

Antes de escribir, mira si ya está en las [incidencias](https://github.com/Gekamil/StudentHub/issues). Si no está, [abre una nueva](https://github.com/Gekamil/StudentHub/issues/new/choose) y rellena el formulario.

No pongas datos personales en las capturas. Los problemas de seguridad tienen su propio camino: [SECURITY.md](SECURITY.md).

## Código

1. Para un cambio grande, abre antes una incidencia y lo hablamos.
2. Haz un fork y crea una rama desde `main`.
3. Prepara el proyecto con los pasos de [Desarrollo](README.md#desarrollo).
4. Haz el cambio más pequeño que resuelva el problema.
5. Pasa las pruebas y compila:

   ```bash
   node --test src/hub/*.test.js server/*.test.js
   npm run build
   ```

6. Abre un pull request y cuenta qué cambia y cómo lo has probado.

Si tocas la lógica de `src/hub`, añade una prueba junto al archivo, como `dates.test.js`. Los textos de la app van en español y en frases cortas.

## Commits

Usamos un prefijo que dice de qué va el cambio: `feat`, `fix`, `docs` o `chore`, con la zona entre paréntesis si ayuda.

```text
fix(hub): any task can be completed from its sheet
```

## Licencia

Lo que envíes se publica con la misma licencia del proyecto, la [AGPL-3.0](LICENSE).
