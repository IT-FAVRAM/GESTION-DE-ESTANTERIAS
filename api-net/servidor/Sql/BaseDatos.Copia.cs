using Dapper;
using Microsoft.Data.Sqlite;

namespace Wms.Servidor.Sql;

/// <summary>Copias de seguridad: VACUUM INTO da una copia coherente sin parar la API.</summary>
public partial class BaseDatos
{
    public async Task CopiarA(string destino)
    {
        await using var conexion = new SqliteConnection(_cadena);
        await conexion.ExecuteAsync("VACUUM INTO @destino", new { destino });
    }

    /// <summary>Abre una copia aparte y devuelve el resultado de PRAGMA integrity_check ("ok" si está bien).</summary>
    public static async Task<string> Comprobar(string fichero)
    {
        await using var conexion = new SqliteConnection(
            new SqliteConnectionStringBuilder { DataSource = fichero, Mode = SqliteOpenMode.ReadOnly, Pooling = false }.ToString());
        return await conexion.ExecuteScalarAsync<string>("PRAGMA integrity_check") ?? "sin respuesta";
    }
}
