using Dapper;
using Microsoft.Data.Sqlite;

namespace Wms.Servidor.Sql;

/// <summary>Escrituras: siempre dentro de una transacción.</summary>
public partial class BaseDatos
{
    /// <summary>Modo WAL: lectores y un escritor a la vez sin bloquearse. Se guarda en el fichero.</summary>
    public async Task ActivarWal()
    {
        await using var conexion = new SqliteConnection(_cadena);
        await conexion.ExecuteAsync("PRAGMA journal_mode = WAL;");
    }

    /// <summary>Varias sentencias en una sola transacción: o se hacen todas o ninguna.</summary>
    public async Task EjecutarJuntas(params (string Sql, object? Parametros)[] pasos)
    {
        await using var conexion = new SqliteConnection(_cadena);
        await conexion.OpenAsync();
        await using var transaccion = await conexion.BeginTransactionAsync();
        foreach (var (sql, parametros) in pasos)
            await conexion.ExecuteAsync(sql, parametros, transaccion);
        await transaccion.CommitAsync();
    }

    /// <summary>Ejecuta todo en una transacción: o se hace entero o nada. Devuelve las filas afectadas.</summary>
    public async Task<int> Ejecutar(string sql, object? parametros = null)
    {
        await using var conexion = new SqliteConnection(_cadena);
        await conexion.OpenAsync();
        await using var transaccion = await conexion.BeginTransactionAsync();
        var filas = await conexion.ExecuteAsync(sql, parametros, transaccion);
        await transaccion.CommitAsync();
        return filas;
    }
}
