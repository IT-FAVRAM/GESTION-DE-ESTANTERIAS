using System.Text.RegularExpressions;

namespace Wms.Compartido;

/// <summary>Lee lo que envía la pistola: "ARTÍCULO // OF25-07221" o "ARTÍCULO | OF25-07221".</summary>
public static partial class Etiqueta
{
    [GeneratedRegex(@"^(.+?)\s*(?://|\||\s-\s)\s*(OF\d{2}-\d+)$", RegexOptions.IgnoreCase)]
    private static partial Regex Lectura();

    [GeneratedRegex(@"^OF(\d{2})[-_]*(\d{1,5})$")]
    private static partial Regex NumeroOrden();

    /// <summary>Devuelve artículo y orden, o null si el texto no es una etiqueta.</summary>
    public static (string Articulo, string Orden)? Leer(string? texto)
    {
        var limpio = Regex.Replace(texto?.Trim() ?? "", @"\s+", " ");
        var lectura = Lectura().Match(limpio);

        return lectura.Success
            ? (lectura.Groups[1].Value.Trim().ToUpperInvariant(), OrdenCanonica(lectura.Groups[2].Value))
            : null;
    }

    /// <summary>
    /// Deja la orden siempre como OFyy-nnnnn para que un espacio o un guion de más
    /// no la convierta en otra distinta. El texto libre se deja tal cual, en mayúsculas.
    /// </summary>
    public static string OrdenCanonica(string? orden)
    {
        var mayusculas = (orden ?? "").Trim().ToUpperInvariant();
        var numero = NumeroOrden().Match(mayusculas.Replace(" ", ""));

        return numero.Success && int.Parse(numero.Groups[2].Value) > 0
            ? $"OF{numero.Groups[1].Value}-{numero.Groups[2].Value.PadLeft(5, '0')}"
            : mayusculas;
    }
}
