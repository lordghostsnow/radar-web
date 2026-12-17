package io.github.lordghostsnow.radar;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class ShareIntentTest {

    @Test
    public void linkedInShareBecomesShareRoute() {
        String text = "Nous recrutons ! https://www.linkedin.com/posts/salma-b_activity-7299999999999999999-AbCd?utm_source=share&utm_medium=member_android";
        assertEquals(
            "https://localhost/?text=Nous%20recrutons%20%21%20https%3A%2F%2Fwww.linkedin.com%2Fposts%2Fsalma-b_activity-7299999999999999999-AbCd%3Futm_source%3Dshare%26utm_medium%3Dmember_android#share",
            ShareIntent.buildUrl("https://localhost", null, text));
    }

    @Test
    public void subjectGoesInTitle() {
        assertEquals("https://localhost/?title=Data%20Analyst&text=x#share",
            ShareIntent.buildUrl("https://localhost/", " Data Analyst ", "x"));
    }

    @Test
    public void emptyShareIsIgnored() {
        assertNull(ShareIntent.buildUrl("https://localhost", "  ", null));
    }
}
