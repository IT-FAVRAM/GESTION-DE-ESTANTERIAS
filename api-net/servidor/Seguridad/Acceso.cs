using System.Security.Claims;
using Wms.Compartido;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Seguridad;

/// <summary>Decide en qué secciones puede operar cada usuario y quién firma cada operación.</summary>
public class Acceso(GruposAd grupos, IFabrica fabrica)
{
    public async Task<Sesion> SesionDe(ClaimsPrincipal usuario)
    {
        var permisos = grupos.PermisosDe(usuario);
        return new Sesion(usuario.Identity?.Name ?? "", permisos, await Secciones(usuario, permisos));
    }

    public async Task<Sesion> ExigirSeccion(ClaimsPrincipal usuario, string seccionCodigo)
    {
        var sesion = await SesionDe(usuario);
        return sesion.PuedeOperarEn(seccionCodigo)
            ? sesion
            : throw ErrorNegocio.Prohibido("No tienes permiso para operar en esta sección.");
    }

    /// <summary>En una cuenta de kiosko el número de operario es obligatorio.</summary>
    public async Task<Autor> AutorDe(Sesion sesion, int? operarioNumero)
    {
        if (operarioNumero is null && sesion.Puede(Permisos.Kiosko))
            throw ErrorNegocio.Invalido("Indica tu número de operario.");

        if (operarioNumero is not null && await fabrica.Operario(operarioNumero.Value) is null)
            throw ErrorNegocio.Invalido("Número de operario desconocido.");

        return new Autor(sesion.Cuenta, operarioNumero);
    }

    private async Task<string[]> Secciones(ClaimsPrincipal usuario, string[] permisos)
    {
        // Carretilleros y administradores operan en toda la fábrica.
        if (permisos.Contains(Permisos.Carretillero) || permisos.Contains(Permisos.Administrar))
            return [.. (await fabrica.Estanterias()).Select(e => e.SeccionCodigo).Distinct()];

        if (!permisos.Contains(Permisos.Operar) && !permisos.Contains(Permisos.Calidad))
            return [];

        var filas = await fabrica.GruposSeccion();
        return [.. filas.Where(f => usuario.IsInRole(f.GrupoAD)).Select(f => f.SeccionCodigo).Distinct()];
    }
}
