namespace Wms.Servidor.Sql;

/// <summary>
/// Hace una copia de wms.db en una carpeta, la comprueba y borra las copias antiguas.
/// Se escribe como ".parcial" y solo al comprobarla se renombra: nunca queda una copia a medias con nombre válido.
/// </summary>
public static class CopiaSeguridad
{
    private const string Patron = "wms-????????-??????.db";

    public static async Task<string> Hacer(BaseDatos bd, string carpeta, int diasGuardar, DateTime ahora)
    {
        Directory.CreateDirectory(carpeta);
        var final = Path.Combine(carpeta, $"wms-{ahora:yyyyMMdd-HHmmss}.db");
        var parcial = final + ".parcial";
        try
        {
            await bd.CopiarA(parcial);
            var resultado = await BaseDatos.Comprobar(parcial);
            if (resultado != "ok") throw new InvalidOperationException($"La copia no pasa la comprobación: {resultado}");
            File.Move(parcial, final);
        }
        finally
        {
            if (File.Exists(parcial)) File.Delete(parcial);
        }
        Limpiar(carpeta, diasGuardar, final, ahora);
        return final;
    }

    // Solo toca ficheros con el nombre de nuestras copias, y nunca la que se acaba de hacer.
    private static void Limpiar(string carpeta, int diasGuardar, string recienHecha, DateTime ahora)
    {
        foreach (var fichero in Directory.EnumerateFiles(carpeta, Patron))
            if (fichero != recienHecha && File.GetLastWriteTime(fichero) < ahora.AddDays(-diasGuardar))
                File.Delete(fichero);
    }
}
