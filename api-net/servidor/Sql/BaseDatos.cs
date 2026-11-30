using Dapper;
using Microsoft.Data.SqlClient;

namespace Wms.Servidor.Sql;

/// <summary>Único punto de entrada a SQL Server. La cadena de conexión no lleva contraseña.</summary>
public class BaseDatos(IConfiguration configuracion)
{
    private readonly string _cadena = configuracion.GetConnectionString("Wms")
        ?? throw new InvalidOperationException("Falta la cadena de conexión 'Wms'.");

    public async Task<IReadOnlyList<T>> Lista<T>(string sql, object? parametros = null)
    {
        await using var conexion = new SqlConnection(_cadena);
        return (await conexion.QueryAsync<T>(sql, parametros)).AsList();
    }

    public async Task<T?> Uno<T>(string sql, object? parametros = null)
    {
        await using var conexion = new SqlConnection(_cadena);
        return await conexion.QuerySingleOrDefaultAsync<T>(sql, parametros);
    }

    /// <summary>Devuelve el número de filas afectadas.</summary>
    public async Task<int> Ejecutar(string sql, object? parametros = null)
    {
        await using var conexion = new SqlConnection(_cadena);
        return await conexion.ExecuteAsync(sql, parametros);
    }
}
