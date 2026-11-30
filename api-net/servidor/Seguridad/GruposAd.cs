using System.Security.Claims;
using Wms.Compartido;

namespace Wms.Servidor.Seguridad;

/// <summary>
/// Traduce grupos del Directorio Activo a permisos de la app.
/// La relación permiso → grupos está en la configuración ("Grupos").
/// Quien no está en ningún grupo no tiene ningún permiso.
/// </summary>
public class GruposAd(IConfiguration configuracion)
{
    private readonly Dictionary<string, string[]> _gruposPorPermiso = Permisos.Todos.ToDictionary(
        permiso => permiso,
        permiso => configuracion.GetSection($"Grupos:{permiso}").Get<string[]>() ?? []);

    public string[] PermisosDe(ClaimsPrincipal usuario)
    {
        var propios = Permisos.Todos.Where(p => PerteneceA(usuario, p)).ToList();

        // Cualquier permiso de trabajo incluye poder ver.
        if (propios.Count > 0 && !propios.Contains(Permisos.Lectura))
            propios.Insert(0, Permisos.Lectura);

        return [.. propios];
    }

    public bool Tiene(ClaimsPrincipal usuario, string permiso) =>
        PermisosDe(usuario).Contains(permiso);

    private bool PerteneceA(ClaimsPrincipal usuario, string permiso) =>
        _gruposPorPermiso[permiso].Any(usuario.IsInRole);
}
