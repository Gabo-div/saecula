import { boxProps, textProps } from '@/lib/boxStyle';

describe('boxProps', () => {
  it('moves the style props into a style and leaves the others', () => {
    const onLayout = () => {};
    expect(boxProps({ testID: 'card', flex: 1, borderTopWidth: 1, onLayout })).toEqual({
      testID: 'card',
      onLayout,
      style: { flex: 1, borderTopWidth: 1 },
    });
  });

  it('spells out the short names', () => {
    expect(boxProps({ bg: '#111', rounded: 22, items: 'center', justify: 'space-between', self: 'center', shrink: 1 })).toEqual({
      style: {
        backgroundColor: '#111',
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'space-between',
        alignSelf: 'center',
        flexShrink: 1,
      },
    });
    expect(boxProps({ px: 1, py: 2, pt: 3, mb: 4, minH: 5, maxW: 6, l: 7, b: 8 })).toEqual({
      style: {
        paddingHorizontal: 1,
        paddingVertical: 2,
        paddingTop: 3,
        marginBottom: 4,
        minHeight: 5,
        maxWidth: 6,
        left: 7,
        bottom: 8,
      },
    });
  });

  it('reads the steps of the spacing scale', () => {
    expect(boxProps({ gap: '$2', px: '$4', mt: '$8', width: '50%' })).toEqual({
      style: { gap: 7, paddingHorizontal: 18, marginTop: 46, width: '50%' },
    });
  });

  it('turns a rotation into a transform', () => {
    expect(boxProps({ rotate: '45deg' })).toEqual({ style: { transform: [{ rotate: '45deg' }] } });
  });

  it('starts from the base style and lets the style prop win', () => {
    expect(boxProps({ flexDirection: 'column', width: 10, style: { width: 20 } }, { flexDirection: 'row' })).toEqual({
      style: [{ flexDirection: 'column', width: 10 }, { width: 20 }],
    });
    expect(boxProps({}, { flexDirection: 'row' })).toEqual({ style: { flexDirection: 'row' } });
  });

  it('ignores a style prop without a value', () => {
    expect(boxProps({ mt: undefined, role: undefined }, { marginTop: 3 })).toEqual({ role: undefined, style: { marginTop: 3 } });
  });
});

describe('textProps', () => {
  it('is Figtree medium unless told otherwise', () => {
    expect(textProps({ color: '#fff', fontSize: 14 })).toEqual({
      style: { color: '#fff', fontSize: 14, fontFamily: 'Figtree_500Medium' },
    });
  });

  it('picks the font file of the weight and the slant', () => {
    const file = (props: object) => textProps(props).style;
    expect(file({ fontWeight: '700' })).toEqual({ fontFamily: 'Figtree_700Bold' });
    expect(file({ fontWeight: '800' })).toEqual({ fontFamily: 'Figtree_800ExtraBold' });
    expect(file({ fontWeight: '600' })).toEqual({ fontFamily: 'Figtree_600SemiBold' });
    expect(file({ fontStyle: 'italic' })).toEqual({ fontFamily: 'Figtree_500Medium_Italic' });
    expect(file({ fontFamily: '$serif' })).toEqual({ fontFamily: 'SourceSerif4_400Regular' });
    expect(file({ fontFamily: '$serif', fontStyle: 'italic' })).toEqual({ fontFamily: 'SourceSerif4_400Regular_Italic' });
    expect(file({ fontFamily: '$serif', fontWeight: '700' })).toEqual({ fontFamily: 'SourceSerif4_600SemiBold' });
  });

  it('leaves a system font its weight', () => {
    expect(textProps({ fontFamily: 'monospace', fontWeight: '600' })).toEqual({
      style: { fontFamily: 'monospace', fontWeight: '600' },
    });
  });

  it('spells out the short names', () => {
    expect(textProps({ text: 'center', mt: '$3', numberOfLines: 2 })).toEqual({
      numberOfLines: 2,
      style: { textAlign: 'center', marginTop: 13, fontFamily: 'Figtree_500Medium' },
    });
  });
});
