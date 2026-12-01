using Dapper;
using Microsoft.Data.Sqlite;

namespace Wms.Servidor.Sql;

/// <summary>
/// Único punto de entrada a la base SQLite del WMS (un fichero en el mismo equipo que la API).
/// El fichero debe estar en un disco local: SQLite no es fiable en carpetas de red.
/// </summary>
public class BaseDatos
{
    private readonly string _cadena;

    public BaseDatos(IConfiguration configuracion, IHostEnvironment entorno)
    {
        var cadena = new SqliteConnectionStringBuilder(configuracion.GetConnectionString("Wms")
            ?? throw new InvalidOperationException("Falta la cadena de conexión 'Wms'."));
        cadena.DataSource = Path.GetFullPath(cadena.DataSource, entorno.ContentRootPath);
        if (new Uri(cadena.DataSource).IsUnc || new DriveInfo(Path.GetPathRoot(cadena.DataSource)!).DriveType == DriveType.Network)
            throw new InvalidOperationException("La base SQLite no puede estar en una carpeta de red.");
        cadena.ForeignKeys = true;
        cadena.RecursiveTriggers = true;   // así INSERT OR REPLACE también dispara los bloqueos del histórico
        cadena.DefaultTimeout = 10;   // segundos esperando si otro proceso está escribiendo
        Ruta = cadena.DataSource;
        _cadena = cadena.ToString();
    }

    public string Ruta { get; }

    public async Task<IReadOnlyList<T>> Lista<T>(string sql, object? parametros = null)
    {
        await using var conexion = new SqliteConnection(_cadena);
        return (await conexion.QueryAsync<T>(sql, parametros)).AsList();
    }

    public async Task<T?> Uno<T>(string sql, object? parametros = null)
    {
        await using var conexion = new SqliteConnection(_cadena);
        return await conexion.QuerySingleOrDefaultAsync<T>(sql, parametros);
    }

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
